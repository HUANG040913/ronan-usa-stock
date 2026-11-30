from __future__ import annotations

import asyncio
import logging
import math
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx
import pandas as pd
import yfinance as yf

from app.config import get_settings
from app.models import (
    CandlePoint,
    EarningsCalendarEvent,
    EarningsHistoryItem,
    MarketSession,
    QuarterlyFinancial,
    SearchResult,
    StockChartResponse,
    StockFundamentals,
    StockQuote,
)
from app.services.indicators import compute_indicators
from app.services.market_hours import ET_TZ, get_market_status

logger = logging.getLogger(__name__)


def _clean_float(value: Any, digits: int | None = None) -> float | None:
    if value is None:
        return None
    try:
        f = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f):
        return None
    return round(f, digits) if digits is not None else f


def _clean_int(value: Any) -> int | None:
    f = _clean_float(value)
    return int(f) if f is not None else None


def _normalize_symbol(symbol: str) -> str:
    return symbol.strip().upper().replace(" ", "")


class TTLCache:
    def __init__(self) -> None:
        self._store: dict[str, tuple[float, Any]] = {}

    def get(self, key: str) -> Any | None:
        item = self._store.get(key)
        if not item:
            return None
        expires_at, value = item
        if time.monotonic() > expires_at:
            self._store.pop(key, None)
            return None
        return value

    def set(self, key: str, value: Any, ttl: int) -> None:
        self._store[key] = (time.monotonic() + ttl, value)


# Range -> (fetch_period, interval, display_days_or_None_for_last_day, prepost)
RANGE_CONFIG: dict[str, tuple[str, str, int | None, bool]] = {
    "1D": ("5d", "5m", 1, True),
    "5D": ("1mo", "15m", 5, False),
    "1M": ("2y", "1d", 31, False),
    "3M": ("2y", "1d", 92, False),
    "6M": ("2y", "1d", 183, False),
    "1Y": ("2y", "1d", 366, False),
    "5Y": ("10y", "1wk", 365 * 5 + 10, False),
}

POPULAR_STOCKS: list[SearchResult] = [
    SearchResult(symbol="AAPL", name="Apple Inc.", exchange="NASDAQ"),
    SearchResult(symbol="NVDA", name="NVIDIA Corporation", exchange="NASDAQ"),
    SearchResult(symbol="MSFT", name="Microsoft Corporation", exchange="NASDAQ"),
    SearchResult(symbol="TSLA", name="Tesla, Inc.", exchange="NASDAQ"),
    SearchResult(symbol="AMZN", name="Amazon.com, Inc.", exchange="NASDAQ"),
    SearchResult(symbol="GOOGL", name="Alphabet Inc.", exchange="NASDAQ"),
    SearchResult(symbol="META", name="Meta Platforms, Inc.", exchange="NASDAQ"),
    SearchResult(symbol="AMD", name="Advanced Micro Devices, Inc.", exchange="NASDAQ"),
    SearchResult(symbol="TSM", name="Taiwan Semiconductor Manufacturing", exchange="NYSE"),
    SearchResult(symbol="AVGO", name="Broadcom Inc.", exchange="NASDAQ"),
    SearchResult(symbol="PLTR", name="Palantir Technologies Inc.", exchange="NASDAQ"),
    SearchResult(symbol="SPY", name="SPDR S&P 500 ETF Trust", exchange="NYSE ARCA", quote_type="ETF"),
    SearchResult(symbol="QQQ", name="Invesco QQQ Trust", exchange="NASDAQ", quote_type="ETF"),
    SearchResult(symbol="VOO", name="Vanguard S&P 500 ETF", exchange="NYSE ARCA", quote_type="ETF"),
]


class MarketDataService:
    def __init__(self) -> None:
        self._quote_cache = TTLCache()
        self._chart_cache = TTLCache()
        self._fundamentals_cache = TTLCache()
        self._semaphore = asyncio.Semaphore(5)

    def _map_yf_market_state(self, raw: str | None) -> MarketSession:
        mapping: dict[str, MarketSession] = {
            "PRE": "PRE",
            "PREPRE": "PRE",
            "REGULAR": "REGULAR",
            "POST": "POST",
            "POSTPOST": "POST",
            "CLOSED": "CLOSED",
        }
        if raw and raw.upper() in mapping:
            return mapping[raw.upper()]
        return get_market_status().session

    def _fetch_quote_sync(self, symbol: str, fallback_name: str = "") -> StockQuote:
        sym = _normalize_symbol(symbol)
        ticker = yf.Ticker(sym)
        info: dict[str, Any] = {}
        try:
            info = ticker.info or {}
        except Exception as exc:
            logger.warning("yfinance info failed for %s: %s", sym, exc)

        name = (
            info.get("shortName")
            or info.get("longName")
            or fallback_name
            or sym
        )
        price = _clean_float(
            info.get("regularMarketPrice") or info.get("currentPrice"), 2
        )
        prev_close = _clean_float(
            info.get("regularMarketPreviousClose") or info.get("previousClose"), 2
        )

        # Fallback to fast history if info lacked price
        sparkline: list[float] = []
        try:
            hist = ticker.history(period="5d", interval="30m", prepost=False)
            if hist is not None and not hist.empty and "Close" in hist:
                closes = [
                    round(float(v), 2)
                    for v in hist["Close"].dropna().tolist()
                    if _clean_float(v) is not None
                ]
                # Downsample to at most 28 points for crisp inline SVG sparkline
                if len(closes) > 28:
                    step = len(closes) / 28
                    sparkline = [closes[int(i * step)] for i in range(27)] + [closes[-1]]
                else:
                    sparkline = closes
                if price is None and closes:
                    price = closes[-1]
        except Exception as exc:
            logger.debug("Sparkline fetch failed for %s: %s", sym, exc)

        change = _clean_float(info.get("regularMarketChange"), 2)
        change_pct = _clean_float(info.get("regularMarketChangePercent"), 2)
        if change is None and price is not None and prev_close:
            change = round(price - prev_close, 2)
        if change_pct is None and change is not None and prev_close:
            change_pct = round((change / prev_close) * 100.0, 2)

        market_state = self._map_yf_market_state(info.get("marketState"))

        # Pre-market & After-hours detection
        ext_price: float | None = None
        ext_change: float | None = None
        ext_change_pct: float | None = None
        ext_session: str | None = None

        pre_price = _clean_float(info.get("preMarketPrice"), 2)
        post_price = _clean_float(info.get("postMarketPrice"), 2)

        if market_state == "PRE" and pre_price is not None:
            ext_price = pre_price
            ext_change = _clean_float(info.get("preMarketChange"), 2)
            ext_change_pct = _clean_float(info.get("preMarketChangePercent"), 2)
            ext_session = "PRE"
        elif market_state in ("POST", "CLOSED") and post_price is not None:
            ext_price = post_price
            ext_change = _clean_float(info.get("postMarketChange"), 2)
            ext_change_pct = _clean_float(info.get("postMarketChangePercent"), 2)
            ext_session = "POST"
        elif pre_price is not None and market_state != "REGULAR":
            ext_price = pre_price
            ext_change = _clean_float(info.get("preMarketChange"), 2)
            ext_change_pct = _clean_float(info.get("preMarketChangePercent"), 2)
            ext_session = "PRE"

        # Compute extended change if yfinance omitted it
        if ext_price is not None and price is not None:
            if ext_change is None:
                ext_change = round(ext_price - price, 2)
            if ext_change_pct is None and price > 0:
                ext_change_pct = round(((ext_price - price) / price) * 100.0, 2)

        return StockQuote(
            symbol=sym,
            name=str(name),
            currency=str(info.get("currency") or "USD"),
            price=price,
            previous_close=prev_close,
            change=change,
            change_percent=change_pct,
            day_high=_clean_float(info.get("regularMarketDayHigh") or info.get("dayHigh"), 2),
            day_low=_clean_float(info.get("regularMarketDayLow") or info.get("dayLow"), 2),
            volume=_clean_int(info.get("regularMarketVolume") or info.get("volume")),
            market_cap=_clean_float(info.get("marketCap"), 0),
            market_state=market_state,
            extended_price=ext_price,
            extended_change=ext_change,
            extended_change_percent=ext_change_pct,
            extended_session=ext_session,  # type: ignore[arg-type]
            sparkline=sparkline,
            updated_at=datetime.now(timezone.utc).isoformat(),
        )

    async def _enrich_quote_with_finnhub(self, quote: StockQuote) -> StockQuote:
        api_key = get_settings().finnhub_api_key.strip()
        if not api_key:
            return quote
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    "https://finnhub.io/api/v1/quote",
                    params={"symbol": quote.symbol, "token": api_key},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    c = _clean_float(data.get("c"), 2)
                    pc = _clean_float(data.get("pc"), 2)
                    if c and c > 0:
                        quote.price = c
                        if pc and pc > 0:
                            quote.previous_close = pc
                            quote.change = round(c - pc, 2)
                            quote.change_percent = round(((c - pc) / pc) * 100.0, 2)
        except Exception as exc:
            logger.debug("Finnhub quote boost failed for %s: %s", quote.symbol, exc)
        return quote

    async def get_quote(
        self, symbol: str, fallback_name: str = "", force_refresh: bool = False
    ) -> StockQuote:
        sym = _normalize_symbol(symbol)
        ttl = get_settings().quote_cache_ttl_seconds
        if not force_refresh:
            cached = self._quote_cache.get(sym)
            if cached is not None:
                return cached

        async with self._semaphore:
            quote = await asyncio.to_thread(self._fetch_quote_sync, sym, fallback_name)
            quote = await self._enrich_quote_with_finnhub(quote)
            self._quote_cache.set(sym, quote, ttl)
            return quote

    async def get_quotes_batch(
        self, items: list[tuple[str, str]], force_refresh: bool = False
    ) -> list[StockQuote]:
        tasks = [
            self.get_quote(sym, name, force_refresh=force_refresh)
            for sym, name in items
        ]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        quotes: list[StockQuote] = []
        for (sym, name), res in zip(items, results):
            if isinstance(res, Exception):
                logger.warning("Quote batch error for %s: %s", sym, res)
                quotes.append(
                    StockQuote(
                        symbol=_normalize_symbol(sym),
                        name=name or sym,
                        updated_at=datetime.now(timezone.utc).isoformat(),
                    )
                )
            else:
                quotes.append(res)
        return quotes

    def _fetch_chart_sync(self, symbol: str, range_key: str) -> StockChartResponse:
        sym = _normalize_symbol(symbol)
        rk = range_key.upper()
        if rk not in RANGE_CONFIG:
            rk = "3M"
        period, interval, display_days, prepost = RANGE_CONFIG[rk]

        ticker = yf.Ticker(sym)
        df = ticker.history(period=period, interval=interval, prepost=prepost, auto_adjust=True)
        if df is None or df.empty:
            return StockChartResponse(
                symbol=sym,
                range=rk,
                interval=interval,
                candles=[],
                indicators=compute_indicators([]),
            )

        # Flatten MultiIndex columns if present
        if isinstance(df.columns, pd.MultiIndex):
            df.columns = df.columns.get_level_values(0)

        all_candles: list[CandlePoint] = []
        seen_times: set[int] = set()
        for idx, row in df.iterrows():
            ts = int(pd.Timestamp(idx).timestamp())
            if ts in seen_times:
                continue
            o = _clean_float(row.get("Open"), 4)
            h = _clean_float(row.get("High"), 4)
            l = _clean_float(row.get("Low"), 4)
            c = _clean_float(row.get("Close"), 4)
            v = _clean_float(row.get("Volume"), 0) or 0.0
            if None in (o, h, l, c):
                continue
            seen_times.add(ts)
            all_candles.append(
                CandlePoint(time=ts, open=o, high=h, low=l, close=c, volume=v)  # type: ignore[arg-type]
            )

        all_candles.sort(key=lambda x: x.time)
        if not all_candles:
            return StockChartResponse(
                symbol=sym,
                range=rk,
                interval=interval,
                candles=[],
                indicators=compute_indicators([]),
            )

        # Determine display cutoff while keeping full history for accurate MA200/RSI/MACD warmup
        last_ts = all_candles[-1].time
        min_time: int | None = None
        if rk == "1D":
            last_dt_et = datetime.fromtimestamp(last_ts, tz=ET_TZ)
            day_start_et = last_dt_et.replace(hour=4, minute=0, second=0, microsecond=0)
            min_time = int(day_start_et.timestamp())
        elif display_days is not None:
            min_time = last_ts - display_days * 86400

        indicators = compute_indicators(all_candles, min_time=min_time)
        visible_candles = (
            [c for c in all_candles if c.time >= min_time]
            if min_time is not None
            else all_candles
        )

        return StockChartResponse(
            symbol=sym,
            range=rk,
            interval=interval,
            candles=visible_candles,
            indicators=indicators,
        )

    async def get_chart(self, symbol: str, range_key: str = "3M") -> StockChartResponse:
        sym = _normalize_symbol(symbol)
        rk = range_key.upper()
        cache_key = f"{sym}:{rk}"
        ttl = 30 if rk in ("1D", "5D") else 300
        cached = self._chart_cache.get(cache_key)
        if cached is not None:
            return cached

        async with self._semaphore:
            chart = await asyncio.to_thread(self._fetch_chart_sync, sym, rk)
            self._chart_cache.set(cache_key, chart, ttl)
            return chart

    def _fetch_fundamentals_sync(self, symbol: str) -> StockFundamentals:
        sym = _normalize_symbol(symbol)
        ticker = yf.Ticker(sym)
        info: dict[str, Any] = {}
        try:
            info = ticker.info or {}
        except Exception as exc:
            logger.warning("Fundamentals info failed for %s: %s", sym, exc)

        # Next earnings date
        next_earnings: str | None = None
        try:
            cal = ticker.calendar
            if isinstance(cal, dict) and cal.get("Earnings Date"):
                ed = cal["Earnings Date"]
                if isinstance(ed, list) and ed:
                    next_earnings = str(ed[0])[:10]
                else:
                    next_earnings = str(ed)[:10]
        except Exception:
            pass

        # Quarterly revenue & net income (most recent 4 quarters)
        quarterly_financials: list[QuarterlyFinancial] = []
        try:
            q_inc = ticker.quarterly_income_stmt
            if q_inc is not None and not q_inc.empty:
                rev_row = None
                for key in ("Total Revenue", "Operating Revenue"):
                    if key in q_inc.index:
                        rev_row = q_inc.loc[key]
                        break
                ni_row = None
                for key in ("Net Income", "Net Income Common Stockholders"):
                    if key in q_inc.index:
                        ni_row = q_inc.loc[key]
                        break

                cols = list(q_inc.columns)[:4]
                for col in reversed(cols):
                    period_label = str(pd.Timestamp(col).strftime("%Y-Q") + str((pd.Timestamp(col).month - 1) // 3 + 1))
                    rev = _clean_float(rev_row[col], 0) if rev_row is not None and col in rev_row else None
                    ni = _clean_float(ni_row[col], 0) if ni_row is not None and col in ni_row else None
                    if rev is not None or ni is not None:
                        quarterly_financials.append(
                            QuarterlyFinancial(period=period_label, revenue=rev, net_income=ni)
                        )
        except Exception as exc:
            logger.debug("Quarterly financials failed for %s: %s", sym, exc)

        # Earnings history (last 4 reported + upcoming if available)
        earnings_history: list[EarningsHistoryItem] = []
        try:
            ed_df = ticker.earnings_dates
            if ed_df is not None and not ed_df.empty:
                today = date.today()
                for idx, row in ed_df.iterrows():
                    dt = pd.Timestamp(idx).date()
                    est = _clean_float(row.get("EPS Estimate"), 2)
                    act = _clean_float(row.get("Reported EPS"), 2)
                    surp = _clean_float(row.get("Surprise(%)"), 2)
                    if dt >= today and act is None:
                        if next_earnings is None:
                            next_earnings = dt.isoformat()
                        continue
                    if act is not None:
                        earnings_history.append(
                            EarningsHistoryItem(
                                date=dt.isoformat(),
                                eps_estimate=est,
                                eps_actual=act,
                                surprise_pct=surp,
                            )
                        )
                    if len(earnings_history) >= 4:
                        break
        except Exception as exc:
            logger.debug("Earnings history failed for %s: %s", sym, exc)

        div_yield = _clean_float(info.get("dividendYield"), 4)
        # yfinance sometimes returns dividendYield already in percentage (e.g., 0.44 for 0.44%) or ratio (0.0044)
        if div_yield is not None and div_yield > 1.0:
            div_yield = round(div_yield / 100.0, 4)

        return StockFundamentals(
            symbol=sym,
            name=str(info.get("shortName") or info.get("longName") or sym),
            sector=info.get("sector"),
            industry=info.get("industry"),
            market_cap=_clean_float(info.get("marketCap"), 0),
            trailing_pe=_clean_float(info.get("trailingPE"), 2),
            forward_pe=_clean_float(info.get("forwardPE"), 2),
            eps_ttm=_clean_float(info.get("trailingEps"), 2),
            forward_eps=_clean_float(info.get("forwardEps"), 2),
            price_to_book=_clean_float(info.get("priceToBook"), 2),
            dividend_yield=div_yield,
            beta=_clean_float(info.get("beta"), 2),
            fifty_two_week_high=_clean_float(info.get("fiftyTwoWeekHigh"), 2),
            fifty_two_week_low=_clean_float(info.get("fiftyTwoWeekLow"), 2),
            average_volume=_clean_int(info.get("averageVolume")),
            profit_margins=_clean_float(info.get("profitMargins"), 4),
            revenue_growth=_clean_float(info.get("revenueGrowth"), 4),
            next_earnings_date=next_earnings,
            quarterly_financials=quarterly_financials,
            earnings_history=earnings_history,
        )

    async def get_fundamentals(self, symbol: str) -> StockFundamentals:
        sym = _normalize_symbol(symbol)
        ttl = get_settings().fundamentals_cache_ttl_seconds
        cached = self._fundamentals_cache.get(sym)
        if cached is not None:
            return cached
        async with self._semaphore:
            data = await asyncio.to_thread(self._fetch_fundamentals_sync, sym)
            self._fundamentals_cache.set(sym, data, ttl)
            return data

    async def get_earnings_calendar(
        self, items: list[tuple[str, str]]
    ) -> list[EarningsCalendarEvent]:
        today = date.today()
        events: list[EarningsCalendarEvent] = []

        async def _for_symbol(sym: str, fallback_name: str) -> list[EarningsCalendarEvent]:
            out: list[EarningsCalendarEvent] = []
            try:
                fund = await self.get_fundamentals(sym)
                if fund.next_earnings_date:
                    try:
                        ed = date.fromisoformat(fund.next_earnings_date[:10])
                        delta = (ed - today).days
                        if -7 <= delta <= 120:
                            out.append(
                                EarningsCalendarEvent(
                                    symbol=fund.symbol,
                                    name=fund.name or fallback_name,
                                    earnings_date=ed.isoformat(),
                                    days_until=delta,
                                    is_upcoming=delta >= 0,
                                )
                            )
                    except ValueError:
                        pass
                # Also include most recent reported earnings within last 30 days
                for h in fund.earnings_history[:1]:
                    try:
                        hd = date.fromisoformat(h.date[:10])
                        delta = (hd - today).days
                        if -35 <= delta < 0:
                            out.append(
                                EarningsCalendarEvent(
                                    symbol=fund.symbol,
                                    name=fund.name or fallback_name,
                                    earnings_date=hd.isoformat(),
                                    eps_estimate=h.eps_estimate,
                                    eps_actual=h.eps_actual,
                                    surprise_pct=h.surprise_pct,
                                    days_until=delta,
                                    is_upcoming=False,
                                )
                            )
                    except ValueError:
                        pass
            except Exception as exc:
                logger.debug("Calendar build failed for %s: %s", sym, exc)
            return out

        nested = await asyncio.gather(*[_for_symbol(s, n) for s, n in items])
        for group in nested:
            events.extend(group)

        # Upcoming first (ascending), then recent reported (descending)
        upcoming = sorted([e for e in events if e.is_upcoming], key=lambda e: e.earnings_date)
        recent = sorted([e for e in events if not e.is_upcoming], key=lambda e: e.earnings_date, reverse=True)
        return upcoming + recent

    async def search_stocks(self, query: str) -> list[SearchResult]:
        q = query.strip()
        if not q:
            return POPULAR_STOCKS

        # Try Yahoo Finance public autocomplete endpoint first
        try:
            async with httpx.AsyncClient(
                timeout=5.0,
                headers={"User-Agent": "Mozilla/5.0 (compatible; USStockPWA/1.0)"},
            ) as client:
                resp = await client.get(
                    "https://query2.finance.yahoo.com/v1/finance/search",
                    params={"q": q, "quotesCount": 12, "newsCount": 0},
                )
                if resp.status_code == 200:
                    quotes = resp.json().get("quotes", [])
                    results: list[SearchResult] = []
                    for item in quotes:
                        sym = str(item.get("symbol") or "").upper()
                        qtype = str(item.get("quoteType") or "")
                        if not sym or qtype not in ("EQUITY", "ETF", "INDEX"):
                            continue
                        # Focus on US markets (avoid foreign suffixes like .TW, .L unless user typed a dot)
                        if "." in sym and "." not in q:
                            continue
                        results.append(
                            SearchResult(
                                symbol=sym,
                                name=str(item.get("shortname") or item.get("longname") or sym),
                                exchange=str(item.get("exchDisp") or item.get("exchange") or ""),
                                quote_type=qtype,
                            )
                        )
                    if results:
                        return results
        except Exception as exc:
            logger.debug("Yahoo search failed for %s: %s", q, exc)

        # Local fallback filter on popular list + direct ticker option
        q_upper = q.upper()
        matched = [
            s
            for s in POPULAR_STOCKS
            if q_upper in s.symbol or q_upper in s.name.upper()
        ]
        if not any(s.symbol == q_upper for s in matched) and q_upper.replace(".", "").isalnum():
            matched.insert(0, SearchResult(symbol=q_upper, name=q_upper, exchange="US"))
        return matched


market_data_service = MarketDataService()
