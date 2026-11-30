from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.auth import require_auth
from app.database import db_session
from app.models import (
    WatchlistItemCreate,
    WatchlistReorderRequest,
    WatchlistResponse,
)
from app.services.market_data import market_data_service
from app.services.market_hours import get_market_status

router = APIRouter(
    prefix="/api/watchlist",
    tags=["watchlist"],
    dependencies=[Depends(require_auth)],
)


@router.get("", response_model=WatchlistResponse)
async def get_watchlist(refresh: bool = Query(default=False)) -> WatchlistResponse:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT symbol, display_name FROM watchlist ORDER BY position ASC, id ASC"
        ).fetchall()

    items_spec = [(r["symbol"], r["display_name"]) for r in rows]
    quotes = await market_data_service.get_quotes_batch(items_spec, force_refresh=refresh)

    return WatchlistResponse(
        market_status=get_market_status(),
        items=quotes,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_watchlist_item(payload: WatchlistItemCreate) -> dict[str, str]:
    symbol = payload.symbol.strip().upper().replace(" ", "")
    if not symbol or not all(c.isalnum() or c in ".-^" for c in symbol):
        raise HTTPException(status_code=400, detail="無效的股票代碼")

    display_name = payload.display_name.strip()
    if not display_name:
        try:
            q = await market_data_service.get_quote(symbol)
            display_name = q.name
        except Exception:
            display_name = symbol

    with db_session() as conn:
        max_pos = conn.execute("SELECT COALESCE(MAX(position), -1) FROM watchlist").fetchone()[0]
        conn.execute(
            """
            INSERT INTO watchlist (symbol, display_name, position)
            VALUES (?, ?, ?)
            ON CONFLICT(symbol) DO UPDATE SET display_name = excluded.display_name
            """,
            (symbol, display_name, max_pos + 1),
        )

    return {"symbol": symbol, "display_name": display_name}


@router.delete("/{symbol}")
def remove_watchlist_item(symbol: str) -> dict[str, bool]:
    sym = symbol.strip().upper()
    with db_session() as conn:
        cur = conn.execute("DELETE FROM watchlist WHERE symbol = ?", (sym,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="自選股中找不到此代碼")
    return {"deleted": True}


@router.put("/reorder")
def reorder_watchlist(payload: WatchlistReorderRequest) -> dict[str, bool]:
    with db_session() as conn:
        for idx, sym in enumerate(payload.symbols):
            conn.execute(
                "UPDATE watchlist SET position = ? WHERE symbol = ?",
                (idx, sym.strip().upper()),
            )
    return {"ok": True}
