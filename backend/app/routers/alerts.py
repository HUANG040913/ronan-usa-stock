from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import require_auth
from app.database import db_session
from app.models import (
    AlertCreate,
    AlertHistoryResponse,
    AlertResponse,
    AlertUpdate,
)
from app.services.alert_worker import check_alerts_once

router = APIRouter(
    prefix="/api/alerts",
    tags=["alerts"],
    dependencies=[Depends(require_auth)],
)


def _row_to_alert(row) -> AlertResponse:
    return AlertResponse(
        id=row["id"],
        symbol=row["symbol"],
        condition=row["condition"],
        target_value=float(row["target_value"]),
        include_extended=bool(row["include_extended"]),
        repeat_mode=row["repeat_mode"],
        note=row["note"] or "",
        is_active=bool(row["is_active"]),
        last_triggered_at=row["last_triggered_at"],
        created_at=row["created_at"],
    )


@router.get("", response_model=list[AlertResponse])
def list_alerts(symbol: str | None = Query(default=None)) -> list[AlertResponse]:
    with db_session() as conn:
        if symbol:
            rows = conn.execute(
                "SELECT * FROM alerts WHERE symbol = ? ORDER BY is_active DESC, id DESC",
                (symbol.strip().upper(),),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM alerts ORDER BY is_active DESC, id DESC"
            ).fetchall()
    return [_row_to_alert(r) for r in rows]


@router.post("", response_model=AlertResponse, status_code=status.HTTP_201_CREATED)
def create_alert(payload: AlertCreate) -> AlertResponse:
    sym = payload.symbol.strip().upper().replace(" ", "")
    if not sym:
        raise HTTPException(status_code=400, detail="無效的股票代碼")

    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO alerts (symbol, condition, target_value, include_extended, repeat_mode, note)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                sym,
                payload.condition,
                payload.target_value,
                1 if payload.include_extended else 0,
                payload.repeat_mode,
                payload.note.strip(),
            ),
        )
        row = conn.execute("SELECT * FROM alerts WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_alert(row)


@router.patch("/{alert_id}", response_model=AlertResponse)
def update_alert(alert_id: int, payload: AlertUpdate) -> AlertResponse:
    with db_session() as conn:
        existing = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="找不到此提醒規則")

        is_active = existing["is_active"] if payload.is_active is None else (1 if payload.is_active else 0)
        target_value = existing["target_value"] if payload.target_value is None else payload.target_value
        include_extended = (
            existing["include_extended"]
            if payload.include_extended is None
            else (1 if payload.include_extended else 0)
        )
        repeat_mode = existing["repeat_mode"] if payload.repeat_mode is None else payload.repeat_mode
        note = existing["note"] if payload.note is None else payload.note.strip()

        conn.execute(
            """
            UPDATE alerts
            SET is_active = ?, target_value = ?, include_extended = ?, repeat_mode = ?, note = ?
            WHERE id = ?
            """,
            (is_active, target_value, include_extended, repeat_mode, note, alert_id),
        )
        row = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
    return _row_to_alert(row)


@router.delete("/{alert_id}")
def delete_alert(alert_id: int) -> dict[str, bool]:
    with db_session() as conn:
        cur = conn.execute("DELETE FROM alerts WHERE id = ?", (alert_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="找不到此提醒規則")
    return {"deleted": True}


@router.get("/history", response_model=list[AlertHistoryResponse])
def list_alert_history(limit: int = Query(default=50, ge=1, le=200)) -> list[AlertHistoryResponse]:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM alert_history ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [
        AlertHistoryResponse(
            id=r["id"],
            alert_id=r["alert_id"],
            symbol=r["symbol"],
            condition=r["condition"],
            target_value=float(r["target_value"]),
            triggered_price=float(r["triggered_price"]),
            market_session=r["market_session"],
            message=r["message"],
            triggered_at=r["triggered_at"],
        )
        for r in rows
    ]


@router.post("/check-now")
async def trigger_alert_check_now() -> dict[str, int]:
    triggered = await check_alerts_once(ignore_market_closed=True)
    return {"triggered": triggered}
