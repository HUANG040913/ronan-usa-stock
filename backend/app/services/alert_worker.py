from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

from app.database import db_session
from app.models import StockQuote
from app.services.market_data import market_data_service
from app.services.market_hours import ET_TZ, get_market_status
from app.services.push_service import send_push_to_all

logger = logging.getLogger(__name__)


def evaluate_alert(
    condition: str,
    target_value: float,
    include_extended: bool,
    quote: StockQuote,
) -> tuple[bool, float | None, str]:
    """Check whether an alert condition is met by the current quote.

    Returns (triggered, effective_price, effective_session).
    """
    use_ext = (
        include_extended
        and quote.extended_price is not None
        and quote.extended_session in ("PRE", "POST")
    )
    effective_price = quote.extended_price if use_ext else quote.price
    effective_session = quote.extended_session if use_ext else quote.market_state

    if effective_price is None:
        return False, None, effective_session or "CLOSED"

    if condition == "price_above":
        return effective_price >= target_value, effective_price, effective_session or "REGULAR"

    if condition == "price_below":
        return effective_price <= target_value, effective_price, effective_session or "REGULAR"

    # Compute effective % change against previous close
    change_pct = quote.change_percent
    if use_ext and quote.previous_close and quote.previous_close > 0:
        change_pct = ((effective_price - quote.previous_close) / quote.previous_close) * 100.0

    if change_pct is None:
        return False, effective_price, effective_session or "REGULAR"

    if condition == "change_pct_above":
        return change_pct >= target_value, effective_price, effective_session or "REGULAR"

    if condition == "change_pct_below":
        return change_pct <= target_value, effective_price, effective_session or "REGULAR"

    return False, effective_price, effective_session or "REGULAR"


def _format_alert_message(
    symbol: str,
    condition: str,
    target_value: float,
    price: float,
    session: str,
    note: str,
) -> tuple[str, str]:
    session_tag = {"PRE": "盤前", "POST": "盤後", "REGULAR": "盤中"}.get(session, "")
    prefix = f"[{session_tag}] " if session_tag else ""

    if condition == "price_above":
        desc = f"突破目標價 ${target_value:.2f}（現價 ${price:.2f}）"
    elif condition == "price_below":
        desc = f"跌破目標價 ${target_value:.2f}（現價 ${price:.2f}）"
    elif condition == "change_pct_above":
        desc = f"漲幅達 {target_value:+.2f}%（現價 ${price:.2f}）"
    else:
        desc = f"跌幅達 {target_value:+.2f}%（現價 ${price:.2f}）"

    title = f"{prefix}{symbol} 到價提醒"
    body = f"{symbol} {desc}" + (f" — {note}" if note else "")
    return title, body


async def check_alerts_once(ignore_market_closed: bool = False) -> int:
    """Evaluate all active alerts and send push notifications for triggered ones."""
    status = get_market_status()
    if not ignore_market_closed and status.session == "CLOSED":
        return 0

    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, symbol, condition, target_value, include_extended,
                   repeat_mode, note, last_triggered_at
            FROM alerts
            WHERE is_active = 1
            """
        ).fetchall()

    if not rows:
        return 0

    today_et = datetime.now(ET_TZ).date().isoformat()
    eligible_rows = []
    for r in rows:
        if r["repeat_mode"] == "daily" and r["last_triggered_at"]:
            try:
                last_dt = datetime.fromisoformat(r["last_triggered_at"]).astimezone(ET_TZ)
                if last_dt.date().isoformat() == today_et:
                    continue
            except ValueError:
                pass
        eligible_rows.append(r)

    if not eligible_rows:
        return 0

    unique_symbols = sorted({r["symbol"] for r in eligible_rows})
    quotes = await market_data_service.get_quotes_batch(
        [(s, s) for s in unique_symbols], force_refresh=True
    )
    quote_map = {q.symbol: q for q in quotes}

    triggered_count = 0
    now_iso = datetime.now(timezone.utc).isoformat()

    for r in eligible_rows:
        q = quote_map.get(r["symbol"])
        if not q:
            continue
        triggered, eff_price, eff_session = evaluate_alert(
            condition=r["condition"],
            target_value=float(r["target_value"]),
            include_extended=bool(r["include_extended"]),
            quote=q,
        )
        if not triggered or eff_price is None:
            continue

        title, body = _format_alert_message(
            symbol=r["symbol"],
            condition=r["condition"],
            target_value=float(r["target_value"]),
            price=eff_price,
            session=eff_session,
            note=r["note"] or "",
        )

        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO alert_history
                    (alert_id, symbol, condition, target_value, triggered_price, market_session, message, triggered_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    r["id"],
                    r["symbol"],
                    r["condition"],
                    float(r["target_value"]),
                    eff_price,
                    eff_session,
                    body,
                    now_iso,
                ),
            )
            if r["repeat_mode"] == "once":
                conn.execute(
                    "UPDATE alerts SET is_active = 0, last_triggered_at = ? WHERE id = ?",
                    (now_iso, r["id"]),
                )
            else:
                conn.execute(
                    "UPDATE alerts SET last_triggered_at = ? WHERE id = ?",
                    (now_iso, r["id"]),
                )

        await asyncio.to_thread(send_push_to_all, title, body, f"/?symbol={r['symbol']}")
        triggered_count += 1
        logger.info("Alert triggered: %s", body)

    return triggered_count
