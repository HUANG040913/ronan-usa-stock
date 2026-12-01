from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


MarketSession = Literal["PRE", "REGULAR", "POST", "CLOSED"]
AlertCondition = Literal[
    "price_above",
    "price_below",
    "change_pct_above",
    "change_pct_below",
]
RepeatMode = Literal["once", "daily"]


class MarketStatusResponse(BaseModel):
    session: MarketSession
    label_zh: str
    et_time: str
    taipei_time: str
    is_trading_day: bool


class StockQuote(BaseModel):
    symbol: str
    name: str
    currency: str = "USD"
    price: float | None = None
    previous_close: float | None = None
    change: float | None = None
    change_percent: float | None = None
    day_high: float | None = None
    day_low: float | None = None
    volume: int | None = None
    market_cap: float | None = None
    market_state: MarketSession = "CLOSED"
    # Extended hours (pre-market / after-hours)
    extended_price: float | None = None
    extended_change: float | None = None
    extended_change_percent: float | None = None
    extended_session: Literal["PRE", "POST"] | None = None
    # Mini intraday/5D sparkline points
    sparkline: list[float] = Field(default_factory=list)
    updated_at: str


class WatchlistItemCreate(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=12)
    display_name: str = ""


class WatchlistReorderRequest(BaseModel):
    symbols: list[str]


class WatchlistResponse(BaseModel):
    market_status: MarketStatusResponse
    items: list[StockQuote]


class SearchResult(BaseModel):
    symbol: str
    name: str
    exchange: str = ""
    quote_type: str = "EQUITY"


class CandlePoint(BaseModel):
    time: int  # Unix timestamp in seconds (Lightweight Charts native format)
    open: float
    high: float
    low: float
    close: float
    volume: float = 0.0


class IndicatorPoint(BaseModel):
    time: int
    value: float


class MacdPoint(BaseModel):
    time: int
    macd: float
    signal: float
    histogram: float


class ChartIndicators(BaseModel):
    ma5: list[IndicatorPoint] = Field(default_factory=list)
    ma20: list[IndicatorPoint] = Field(default_factory=list)
    ma60: list[IndicatorPoint] = Field(default_factory=list)
    ma200: list[IndicatorPoint] = Field(default_factory=list)
    rsi14: list[IndicatorPoint] = Field(default_factory=list)
    macd: list[MacdPoint] = Field(default_factory=list)


class StockChartResponse(BaseModel):
    symbol: str
    range: str
    interval: str
    candles: list[CandlePoint]
    indicators: ChartIndicators


class QuarterlyFinancial(BaseModel):
    period: str
    revenue: float | None = None
    net_income: float | None = None


class EarningsHistoryItem(BaseModel):
    date: str
    eps_estimate: float | None = None
    eps_actual: float | None = None
    surprise_pct: float | None = None


class StockFundamentals(BaseModel):
    symbol: str
    name: str
    sector: str | None = None
    industry: str | None = None
    market_cap: float | None = None
    trailing_pe: float | None = None
    forward_pe: float | None = None
    eps_ttm: float | None = None
    forward_eps: float | None = None
    price_to_book: float | None = None
    dividend_yield: float | None = None
    beta: float | None = None
    fifty_two_week_high: float | None = None
    fifty_two_week_low: float | None = None
    average_volume: int | None = None
    profit_margins: float | None = None
    revenue_growth: float | None = None
    next_earnings_date: str | None = None
    quarterly_financials: list[QuarterlyFinancial] = Field(default_factory=list)
    earnings_history: list[EarningsHistoryItem] = Field(default_factory=list)


class EarningsCalendarEvent(BaseModel):
    symbol: str
    name: str
    earnings_date: str
    timing: str = ""  # BMO | AMC | ""
    eps_estimate: float | None = None
    eps_actual: float | None = None
    surprise_pct: float | None = None
    days_until: int | None = None
    is_upcoming: bool = True


class AlertCreate(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=12)
    condition: AlertCondition
    target_value: float
    include_extended: bool = True
    repeat_mode: RepeatMode = "once"
    note: str = Field(default="", max_length=200)


class AlertUpdate(BaseModel):
    is_active: bool | None = None
    target_value: float | None = None
    include_extended: bool | None = None
    repeat_mode: RepeatMode | None = None
    note: str | None = None


class AlertResponse(BaseModel):
    id: int
    symbol: str
    condition: AlertCondition
    target_value: float
    include_extended: bool
    repeat_mode: RepeatMode
    note: str
    is_active: bool
    last_triggered_at: str | None = None
    created_at: str


class AlertHistoryResponse(BaseModel):
    id: int
    alert_id: int | None = None
    symbol: str
    condition: str
    target_value: float
    triggered_price: float
    market_session: str
    message: str
    triggered_at: str


class PushSubscriptionKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscriptionCreate(BaseModel):
    endpoint: str
    keys: PushSubscriptionKeys


class LoginRequest(BaseModel):
    password: str


BuySignalType = Literal["PULLBACK", "OVERSOLD", "OVERSOLD_WEAK", "NONE"]


class BuyCheckItem(BaseModel):
    label: str
    passed: bool
    detail: str
    severity: Literal["pass", "fail", "warn"] = "pass"


class StockBuySignal(BaseModel):
    symbol: str
    profile: Literal["tech", "semi"]
    profile_label: str
    signal: BuySignalType = "NONE"
    signal_label: str = ""
    summary: str = ""
    price: float | None = None
    ma50: float | None = None
    ma50_diff_pct: float | None = None
    ma200: float | None = None
    rsi14: float | None = None
    bb_lower: float | None = None
    checks: list[BuyCheckItem] = Field(default_factory=list)


class ScreenerStockItem(BaseModel):
    symbol: str
    name: str
    price: float | None = None
    change: float | None = None
    change_percent: float | None = None
    ma50: float | None = None
    ma50_diff_pct: float | None = None
    ma200: float | None = None
    rsi14: float | None = None
    buy_signal: BuySignalType = "NONE"
    buy_signal_label: str = ""
    updated_at: str


class ScreenerListResponse(BaseModel):
    key: str
    title: str
    market_status: MarketStatusResponse
    items: list[ScreenerStockItem]
    updated_at: str


GammaSignalLevel = Literal["STRIKE", "WATCH", "WAIT"]


class GammaStrikeItem(BaseModel):
    symbol: str
    name: str
    role: str = ""
    underlying: str = ""
    price: float | None = None
    change_percent: float | None = None
    ma50: float | None = None
    ma50_diff_pct: float | None = None
    ma200: float | None = None
    above_ma200: bool | None = None
    rsi14: float | None = None
    bb_lower: float | None = None
    below_bb_lower: bool = False
    drawdown_20d_pct: float | None = None
    signal: GammaSignalLevel = "WAIT"
    signal_label: str = "觀望"
    strategy_tag: str = "觀望"
    reasons: list[str] = Field(default_factory=list)
    suggested_action: str = ""
    signal_score: int = 0
    updated_at: str


class GammaStrikeResponse(BaseModel):
    protocol_name: str
    market_status: MarketStatusResponse
    strike_count: int
    watch_count: int
    wait_count: int
    items: list[GammaStrikeItem]
    updated_at: str


class AiDeviceStockItem(BaseModel):
    symbol: str
    name: str
    category: str
    category_label: str
    role: str
    price: float | None = None
    change_percent: float | None = None
    change_1m_pct: float | None = None
    ma50: float | None = None
    ma50_diff_pct: float | None = None
    rsi14: float | None = None
    vol_ratio: float | None = None
    is_volume_surge: bool = False
    updated_at: str


class AiDevicesResponse(BaseModel):
    categories: dict[str, str]
    market_status: MarketStatusResponse
    items: list[AiDeviceStockItem]
    updated_at: str
