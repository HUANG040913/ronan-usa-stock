from __future__ import annotations

from fastapi import APIRouter, Depends

from app.auth import require_auth
from app.database import db_session
from app.models import EarningsCalendarEvent
from app.services.market_data import market_data_service

router = APIRouter(
    prefix="/api/earnings",
    tags=["earnings"],
    dependencies=[Depends(require_auth)],
)


@router.get("", response_model=list[EarningsCalendarEvent])
async def get_watchlist_earnings() -> list[EarningsCalendarEvent]:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT symbol, display_name FROM watchlist ORDER BY position ASC, id ASC"
        ).fetchall()
    items = [(r["symbol"], r["display_name"]) for r in rows]
    return await market_data_service.get_earnings_calendar(items)
