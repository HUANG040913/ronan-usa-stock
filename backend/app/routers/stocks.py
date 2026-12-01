from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from app.auth import require_auth
from app.models import (
    MarketStatusResponse,
    SearchResult,
    StockBuySignal,
    StockChartResponse,
    StockFundamentals,
    StockQuote,
)
from app.services.market_data import market_data_service
from app.services.market_hours import get_market_status
from app.services.screener import screener_service

router = APIRouter(
    prefix="/api/stocks",
    tags=["stocks"],
    dependencies=[Depends(require_auth)],
)


@router.get("/market-status", response_model=MarketStatusResponse)
def market_status() -> MarketStatusResponse:
    return get_market_status()


@router.get("/search", response_model=list[SearchResult])
async def search_stocks(q: str = Query(default="", max_length=40)) -> list[SearchResult]:
    return await market_data_service.search_stocks(q)


@router.get("/{symbol}/quote", response_model=StockQuote)
async def get_stock_quote(
    symbol: str, refresh: bool = Query(default=False)
) -> StockQuote:
    return await market_data_service.get_quote(symbol, force_refresh=refresh)


@router.get("/{symbol}/chart", response_model=StockChartResponse)
async def get_stock_chart(
    symbol: str,
    range: str = Query(default="3M", pattern="^(1D|5D|1M|3M|6M|1Y|5Y|1d|5d|1m|3m|6m|1y|5y)$"),
) -> StockChartResponse:
    return await market_data_service.get_chart(symbol, range_key=range)


@router.get("/{symbol}/fundamentals", response_model=StockFundamentals)
async def get_stock_fundamentals(symbol: str) -> StockFundamentals:
    return await market_data_service.get_fundamentals(symbol)


@router.get("/{symbol}/buy-signal", response_model=StockBuySignal)
async def get_stock_buy_signal(symbol: str) -> StockBuySignal:
    next_earnings: str | None = None
    try:
        fund = await market_data_service.get_fundamentals(symbol)
        next_earnings = fund.next_earnings_date
    except Exception:
        pass
    return await screener_service.get_stock_buy_signal(
        symbol, next_earnings_date=next_earnings
    )
