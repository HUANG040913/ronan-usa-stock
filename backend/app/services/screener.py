from __future__ import annotations

import asyncio
import logging
import math
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

import pandas as pd
import yfinance as yf

from app.data.universes import (
    AI_DEVICE_CATEGORIES,
    AI_DEVICES_UNIVERSE,
    GAMMA_STRIKE_TOP_10,
    SEMI_TOP_30,
    TECH_TOP_50,
    UniverseItem,
)
from app.models import (
    AiDeviceStockItem,
    AiDevicesResponse,
    BuyCheckItem,
    BuySignalType,
    GammaSignalLevel,
    GammaStrikeItem,
    GammaStrikeResponse,
    ScreenerListResponse,
    ScreenerStockItem,
    StockBuySignal,
)
from app.services.market_data import TTLCache
from app.services.market_hours import get_market_status

logger = logging.getLogger(__name__)


def _clean(val: Any, digits: int | None = 2) -> float | None:
    if val is None:
        return None
    try:
        f = float(val)
    except (TypeError, ValueError):
        return None
    if math.isnan(f) or math.isinf(f):
        return None
    return round(f, digits) if digits is not None else f


@dataclass
class TickerMetrics:
    price: float | None = None
    change: float | None = None
    change_percent: float | None = None
    ma50: float | None = None
    ma50_diff_pct: float | None = None
    ma200: float | None = None
    rsi14: float | None = None
    bb_lower: float | None = None
    drawdown_20d_pct: float | None = None
    change_1m_pct: float | None = None
    vol_ratio: float | None = None


def compute_ticker_metrics(
    closes: pd.Series,
    volumes: pd.Series | None = None,
) -> TickerMetrics:
    """Compute Price, MA50, MA200, Wilder RSI(14), BB Lower, 20D drawdown, 1M % and Vol Ratio."""
    c = pd.to_numeric(closes, errors="coerce").dropna()
    if c.empty:
        return TickerMetrics()

    price = _clean(c.iloc[-1], 2)
    if price is None:
        return TickerMetrics()

    change = None
    change_pct = None
    if len(c) >= 2:
        prev = _clean(c.iloc[-2], 4)
        if prev and prev > 0:
            change = round(price - prev, 2)
            change_pct = round(((price - prev) / prev) * 100.0, 2)

    ma50 = _clean(c.tail(50).mean(), 2) if len(c) >= 50 else None
    ma50_diff_pct = (
        round(((price - ma50) / ma50) * 100.0, 2) if ma50 and ma50 > 0 else None
    )
    ma200 = _clean(c.tail(200).mean(), 2) if len(c) >= 200 else None

    # Wilder's RSI(14)
    rsi14: float | None = None
    if len(c) >= 15:
        delta = c.diff()
        gain = delta.clip(lower=0.0)
        loss = -delta.clip(upper=0.0)
        avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean().iloc[-1]
        avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean().iloc[-1]
        if avg_loss == 0.0:
            rsi14 = 50.0 if avg_gain == 0.0 else 100.0
        else:
            rs = avg_gain / avg_loss
            rsi14 = _clean(100.0 - (100.0 / (1.0 + rs)), 2)

    # 20-day Bollinger lower band (2 sigma) & 20-day high drawdown
    bb_lower: float | None = None
    drawdown_20d_pct: float | None = None
    if len(c) >= 20:
        w20 = c.tail(20)
        mean20 = float(w20.mean())
        std20 = float(w20.std(ddof=0))
        bb_lower = _clean(mean20 - 2.0 * std20, 2)
        high20 = float(w20.max())
        if high20 > 0:
            drawdown_20d_pct = round(((price - high20) / high20) * 100.0, 2)

    # 1-month (~21 trading days) return
    change_1m_pct: float | None = None
    if len(c) >= 22:
        base_1m = _clean(c.iloc[-22], 4)
        if base_1m and base_1m > 0:
            change_1m_pct = round(((price - base_1m) / base_1m) * 100.0, 2)

    # Relative volume ratio (today / 20D avg excluding today)
    vol_ratio: float | None = None
    if volumes is not None:
        v = pd.to_numeric(volumes, errors="coerce").dropna()
        if len(v) >= 21:
            avg20_vol = float(v.iloc[-21:-1].mean())
            latest_vol = float(v.iloc[-1])
            if avg20_vol > 0:
                vol_ratio = _clean(latest_vol / avg20_vol, 2)

    return TickerMetrics(
        price=price,
        change=change,
        change_percent=change_pct,
        ma50=ma50,
        ma50_diff_pct=ma50_diff_pct,
        ma200=ma200,
        rsi14=rsi14,
        bb_lower=bb_lower,
        drawdown_20d_pct=drawdown_20d_pct,
        change_1m_pct=change_1m_pct,
        vol_ratio=vol_ratio,
    )


SEMI_SYMBOL_SET: set[str] = {item.symbol for item in SEMI_TOP_30}


def evaluate_stock_buy_signal(
    symbol: str,
    m: TickerMetrics,
    profile: str | None = None,
    next_earnings_date: str | None = None,
) -> StockBuySignal:
    """Evaluate Trend Pullback (Strategy 1) and Oversold Dip (Strategy 2) with
    differentiated thresholds for Tech vs. higher-volatility Semiconductor stocks.
    """
    sym = symbol.strip().upper()
    resolved_profile = (
        "semi"
        if (profile == "semi" or (profile is None and sym in SEMI_SYMBOL_SET))
        else "tech"
    )
    is_semi = resolved_profile == "semi"
    profile_label = "半導體參數" if is_semi else "科技股參數"

    # Differentiated thresholds (Semiconductors allow wider pullback & deeper dip)
    pb_low = -5.0 if is_semi else -3.0
    pb_high = 2.5 if is_semi else 2.0
    pb_rsi_max = 48.0
    dip_rsi_max = 32.0
    dip_ma50_pct = -12.0 if is_semi else -8.0

    checks: list[BuyCheckItem] = []

    if m.price is None:
        return StockBuySignal(
            symbol=sym,
            profile=resolved_profile,  # type: ignore[arg-type]
            profile_label=profile_label,
            signal="NONE",
            signal_label="",
            summary="暫無最新日線報價，無法完成買點健檢",
            checks=[],
        )

    price = m.price
    ma50 = m.ma50
    ma50_diff = m.ma50_diff_pct
    ma200 = m.ma200
    rsi = m.rsi14
    bb_lower = m.bb_lower

    # Check 1: MA200 long-term bull structure
    above_ma200 = ma200 is not None and price > ma200
    golden_stack = (
        above_ma200 and ma50 is not None and ma200 is not None and ma50 > ma200
    )
    if ma200 is None:
        checks.append(
            BuyCheckItem(
                label="長線趨勢（MA200 多頭排列）",
                passed=False,
                severity="warn",
                detail="歷史資料不足 200 個交易日，無法計算 MA200",
            )
        )
    elif golden_stack:
        checks.append(
            BuyCheckItem(
                label="長線趨勢（MA200 多頭排列）",
                passed=True,
                severity="pass",
                detail=f"現價 ${price:.2f} > MA50 ${ma50:.2f} > MA200 ${ma200:.2f}（多頭結構）",
            )
        )
    elif above_ma200:
        checks.append(
            BuyCheckItem(
                label="長線趨勢（MA200 多頭排列）",
                passed=False,
                severity="warn",
                detail=f"站穩 MA200 (${ma200:.2f})，但 MA50 尚未站上 MA200",
            )
        )
    else:
        checks.append(
            BuyCheckItem(
                label="長線趨勢（MA200 多頭排列）",
                passed=False,
                severity="fail",
                detail=f"現價 ${price:.2f} 位於 MA200 (${ma200:.2f}) 下方，屬弱勢格局",
            )
        )

    # Check 2: MA50 Pullback zone
    in_pullback_zone = (
        ma50_diff is not None and pb_low <= ma50_diff <= pb_high
    )
    if ma50 is None or ma50_diff is None:
        checks.append(
            BuyCheckItem(
                label=f"MA50 回測區間（{pb_low:+.1f}% ~ {pb_high:+.1f}%）",
                passed=False,
                severity="warn",
                detail="資料不足 50 個交易日，無法計算 MA50",
            )
        )
    elif in_pullback_zone:
        checks.append(
            BuyCheckItem(
                label=f"MA50 回測區間（{pb_low:+.1f}% ~ {pb_high:+.1f}%）",
                passed=True,
                severity="pass",
                detail=f"MA50 = ${ma50:.2f}，目前乖離 {ma50_diff:+.2f}%（落入回測支撐帶）",
            )
        )
    else:
        pos_note = "高於區間，尚未拉回" if ma50_diff > pb_high else "已深跌破 MA50 支撐帶"
        checks.append(
            BuyCheckItem(
                label=f"MA50 回測區間（{pb_low:+.1f}% ~ {pb_high:+.1f}%）",
                passed=False,
                severity="fail",
                detail=f"MA50 = ${ma50:.2f}，目前乖離 {ma50_diff:+.2f}%（{pos_note}）",
            )
        )

    # Check 3: RSI(14) cooling / oversold
    rsi_cooled = rsi is not None and rsi <= pb_rsi_max
    rsi_oversold = rsi is not None and rsi <= dip_rsi_max
    if rsi is None:
        checks.append(
            BuyCheckItem(
                label=f"RSI(14) 溫度（回測 ≤ {pb_rsi_max:.0f} / 超賣 ≤ {dip_rsi_max:.0f}）",
                passed=False,
                severity="warn",
                detail="暫無足夠資料計算 RSI(14)",
            )
        )
    elif rsi_oversold:
        checks.append(
            BuyCheckItem(
                label=f"RSI(14) 溫度（回測 ≤ {pb_rsi_max:.0f} / 超賣 ≤ {dip_rsi_max:.0f}）",
                passed=True,
                severity="pass",
                detail=f"RSI = {rsi:.1f}（已進入 ≤ {dip_rsi_max:.0f} 深度超賣區）",
            )
        )
    elif rsi_cooled:
        checks.append(
            BuyCheckItem(
                label=f"RSI(14) 溫度（回測 ≤ {pb_rsi_max:.0f} / 超賣 ≤ {dip_rsi_max:.0f}）",
                passed=True,
                severity="pass",
                detail=f"RSI = {rsi:.1f}（短線已降溫至健康回測區）",
            )
        )
    else:
        hot_note = "短線偏熱，勿追高" if rsi >= 70 else "動能偏強，尚未明顯降溫"
        checks.append(
            BuyCheckItem(
                label=f"RSI(14) 溫度（回測 ≤ {pb_rsi_max:.0f} / 超賣 ≤ {dip_rsi_max:.0f}）",
                passed=False,
                severity="warn" if rsi >= 70 else "fail",
                detail=f"RSI = {rsi:.1f}（{hot_note}）",
            )
        )

    # Check 4: Bollinger lower band / Deep MA50 negative deviation
    below_bb = bb_lower is not None and price <= bb_lower
    deep_dip = ma50_diff is not None and ma50_diff <= dip_ma50_pct
    if below_bb or deep_dip:
        parts = []
        if below_bb and bb_lower is not None:
            parts.append(f"跌破布林下軌 ${bb_lower:.2f}")
        if deep_dip and ma50_diff is not None:
            parts.append(f"負乖離 {ma50_diff:+.1f}% ≤ {dip_ma50_pct:.0f}%")
        checks.append(
            BuyCheckItem(
                label=f"急殺條件（布林下軌或負乖離 ≤ {dip_ma50_pct:.0f}%）",
                passed=True,
                severity="pass",
                detail="、".join(parts),
            )
        )
    else:
        bb_txt = f"布林下軌 ${bb_lower:.2f}" if bb_lower is not None else "無布林資料"
        checks.append(
            BuyCheckItem(
                label=f"急殺條件（布林下軌或負乖離 ≤ {dip_ma50_pct:.0f}%）",
                passed=False,
                severity="fail",
                detail=f"現價高於{bb_txt}，尚未觸發極端超賣",
            )
        )

    # Check 5: Earnings event risk (within 7 days)
    if next_earnings_date:
        try:
            ed = datetime.strptime(next_earnings_date[:10], "%Y-%m-%d").date()
            days_left = (ed - datetime.now(timezone.utc).date()).days
            if 0 <= days_left <= 7:
                checks.append(
                    BuyCheckItem(
                        label="財報避雷檢查（7 天內）",
                        passed=False,
                        severity="warn",
                        detail=f"距離下次財報（{ed.isoformat()}）僅剩 {days_left} 天，留意跳空風險",
                    )
                )
            else:
                checks.append(
                    BuyCheckItem(
                        label="財報避雷檢查（7 天內）",
                        passed=True,
                        severity="pass",
                        detail=f"下次財報日 {ed.isoformat()}，短期無財報跳空干擾",
                    )
                )
        except ValueError:
            pass

    # Final buy signal verdict
    signal: BuySignalType = "NONE"
    signal_label = ""
    summary = "目前尚未觸發黃金回測或超賣急殺買點，可先追蹤等待拉回。"

    hit_pullback = golden_stack and in_pullback_zone and rsi_cooled
    hit_oversold = rsi_oversold and (below_bb or deep_dip)

    if hit_pullback:
        signal = "PULLBACK"
        signal_label = "黃金回測"
        summary = "符合強勢股多頭回測：站穩 MA200 多頭排列、拉回 MA50 支撐帶且 RSI 已降溫，適合分批布局。"
    elif hit_oversold and above_ma200:
        signal = "OVERSOLD"
        signal_label = "優質急殺"
        summary = "符合超賣急殺且長線仍在 MA200 之上：屬多頭趨勢中的情緒性錯殺，留意量縮止跌承接。"
    elif hit_oversold:
        signal = "OVERSOLD_WEAK"
        signal_label = "弱勢反彈"
        summary = "技術面深度超賣，但股價位於 MA200 下方；若操作請定位為短線反彈並嚴守停損。"
    elif rsi is not None and rsi >= 72.0:
        summary = f"目前 RSI = {rsi:.1f} 短線過熱，建議避免追高，等回測 MA50 再觀察。"

    return StockBuySignal(
        symbol=sym,
        profile=resolved_profile,  # type: ignore[arg-type]
        profile_label=profile_label,
        signal=signal,
        signal_label=signal_label,
        summary=summary,
        price=price,
        ma50=ma50,
        ma50_diff_pct=ma50_diff,
        ma200=ma200,
        rsi14=rsi,
        bb_lower=bb_lower,
        checks=checks,
    )


def evaluate_gamma_strike(
    m: TickerMetrics,
) -> tuple[GammaSignalLevel, str, str, list[str], str, int]:
    """Strategy A (Trend Pullback) + Strategy B (Oversold Panic) hybrid 3-tier protocol."""
    if m.price is None:
        return "WAIT", "無資料", "觀望", ["暫無最新報價資料"], "等待行情更新", 0

    price = m.price
    rsi = m.rsi14
    ma50 = m.ma50
    ma200 = m.ma200
    bb_lower = m.bb_lower
    dd20 = m.drawdown_20d_pct

    above_ma200 = ma200 is not None and price > ma200
    near_or_below_ma50 = ma50 is not None and price <= ma50 * 1.02
    below_ma50 = ma50 is not None and price < ma50
    below_bb = bb_lower is not None and price <= bb_lower

    # Strategy A: Bull trend pullback to MA50 + oversold RSI
    hit_a = above_ma200 and near_or_below_ma50 and (rsi is not None and rsi <= 40.0)

    # Strategy B: Sharp oversold panic (RSI <= 32 AND drawdown <= -15% or below BB lower)
    hit_b_heavy = (
        (rsi is not None and rsi <= 28.0)
        and (dd20 is not None and dd20 <= -20.0)
    )
    hit_b = (rsi is not None and rsi <= 32.0) and (
        (dd20 is not None and dd20 <= -15.0) or below_bb
    )

    reasons: list[str] = []

    if hit_a or hit_b or hit_b_heavy:
        if hit_a:
            reasons.append("站穩 MA200 多頭結構且回測 MA50 支撐")
        if rsi is not None and rsi <= 40.0:
            reasons.append(f"RSI(14) 降至 {rsi:.1f} 進入超賣擊發帶")
        if dd20 is not None and dd20 <= -15.0:
            reasons.append(f"近 20 日高點回撤 {dd20:.1f}%")
        if below_bb:
            reasons.append("價格跌破 20 日布林下軌 (2σ)")

        if hit_a and (hit_b or hit_b_heavy):
            tag = "A+B 雙重擊發"
            score = 100
        elif hit_b_heavy:
            tag = "策略B 極端重擊"
            score = 95
        elif hit_b:
            tag = "策略B 超賣急殺"
            score = 88
        else:
            tag = "策略A 趨勢回測"
            score = 82

        action = (
            "重擊買點：可執行第二批 40% 加碼，嚴守停損紀律"
            if hit_b_heavy
            else "第一槍擊發：建議分批進場 30% 試單，留現金待二次回測"
        )
        return "STRIKE", "STRIKE 擊發", tag, reasons, action, score

    # WATCH zone (準備區)
    watch_rsi_pullback = (rsi is not None and rsi <= 42.0) and (
        (dd20 is not None and dd20 <= -10.0)
        or (ma50 is not None and price <= ma50 * 1.03)
    )
    watch_ma50 = below_ma50 and (rsi is not None and rsi < 48.0)

    if watch_rsi_pullback or watch_ma50:
        if below_ma50:
            reasons.append(f"已跌破 MA50（乖離 {m.ma50_diff_pct:+.1f}%）" if m.ma50_diff_pct is not None else "已跌破 MA50")
        elif ma50 is not None and price <= ma50 * 1.03:
            reasons.append("接近 MA50 關鍵支撐區")
        if rsi is not None and rsi <= 48.0:
            reasons.append(f"RSI(14) = {rsi:.1f} 降溫中")
        if dd20 is not None and dd20 <= -10.0:
            reasons.append(f"20 日回撤達 {dd20:.1f}%")
        score = int(60 - (rsi if rsi is not None else 45) * 0.5)
        return (
            "WATCH",
            "準備區",
            "留意止跌",
            reasons,
            "進入觀察雷達：等待 RSI < 32 或量縮止跌訊號再扣板機",
            max(40, score),
        )

    # WAIT zone (觀望)
    if rsi is not None and rsi >= 70.0:
        reasons.append(f"RSI(14) = {rsi:.1f} 短線過熱")
        action = "情緒偏熱：勿追高 3x 槓桿，可評估分批減碼鎖利"
    elif ma200 is not None and price < ma200:
        reasons.append("位於 MA200 下方，中期偏弱勢")
        action = "暫不搶反彈：靜待極端超賣（RSI ≤ 32 且回撤 ≥ 15%）"
    else:
        reasons.append("尚未進入回測或超賣區間")
        action = "保持耐心觀望，等拉回至 MA50 或 RSI 降溫"

    score = int(30 - (rsi if rsi is not None else 50) * 0.2)
    return "WAIT", "觀望", "觀望", reasons, action, max(1, score)


class ScreenerService:
    def __init__(self) -> None:
        self._cache = TTLCache()
        self._lock = asyncio.Lock()

    def _download_batch_sync(
        self, symbols: list[str], period: str = "1y"
    ) -> dict[str, TickerMetrics]:
        unique_syms = list(dict.fromkeys(symbols))
        if not unique_syms:
            return {}

        df = yf.download(
            tickers=unique_syms,
            period=period,
            interval="1d",
            group_by="ticker",
            auto_adjust=True,
            threads=True,
            progress=False,
        )

        metrics_map: dict[str, TickerMetrics] = {}
        if df is None or df.empty:
            return metrics_map

        is_multi = isinstance(df.columns, pd.MultiIndex)
        for sym in unique_syms:
            try:
                if is_multi:
                    if sym in df.columns.get_level_values(0):
                        sub = df[sym]
                    elif sym in df.columns.get_level_values(1):
                        sub = df.xs(sym, axis=1, level=1)
                    else:
                        continue
                else:
                    if len(unique_syms) == 1:
                        sub = df
                    else:
                        continue

                if "Close" not in sub:
                    continue
                closes = sub["Close"]
                volumes = sub["Volume"] if "Volume" in sub else None
                metrics_map[sym] = compute_ticker_metrics(closes, volumes)
            except Exception as exc:
                logger.debug("Screener metric calc failed for %s: %s", sym, exc)

        return metrics_map

    async def _get_metrics_cached(
        self, cache_key: str, items: list[UniverseItem], period: str, force_refresh: bool
    ) -> tuple[dict[str, TickerMetrics], str]:
        if not force_refresh:
            cached = self._cache.get(cache_key)
            if cached is not None:
                return cached

        async with self._lock:
            if not force_refresh:
                cached = self._cache.get(cache_key)
                if cached is not None:
                    return cached

            symbols = [item.symbol for item in items]
            metrics = await asyncio.to_thread(self._download_batch_sync, symbols, period)
            now_iso = datetime.now(timezone.utc).isoformat()
            ttl = 300 if get_market_status().session != "CLOSED" else 1800
            self._cache.set(cache_key, (metrics, now_iso), ttl)
            return metrics, now_iso

    async def get_screener_list(
        self, key: str, force_refresh: bool = False
    ) -> ScreenerListResponse:
        if key == "semi30":
            universe = SEMI_TOP_30
            title = "半導體前 30 成分股"
            profile = "semi"
        else:
            key = "tech50"
            universe = TECH_TOP_50
            title = "美股前 50 科技股"
            profile = "tech"

        # Use 1y period so MA200, MA50, RSI(14), and Bollinger lower band are all accurate
        metrics_map, updated_at = await self._get_metrics_cached(
            f"screener:{key}", universe, period="1y", force_refresh=force_refresh
        )

        rows: list[ScreenerStockItem] = []
        for item in universe:
            m = metrics_map.get(item.symbol, TickerMetrics())
            sig = evaluate_stock_buy_signal(item.symbol, m, profile=profile)
            rows.append(
                ScreenerStockItem(
                    symbol=item.symbol,
                    name=item.name,
                    price=m.price,
                    change=m.change,
                    change_percent=m.change_percent,
                    ma50=m.ma50,
                    ma50_diff_pct=m.ma50_diff_pct,
                    ma200=m.ma200,
                    rsi14=m.rsi14,
                    buy_signal=sig.signal,
                    buy_signal_label=sig.signal_label,
                    updated_at=updated_at,
                )
            )

        return ScreenerListResponse(
            key=key,
            title=title,
            market_status=get_market_status(),
            items=rows,
            updated_at=updated_at,
        )

    async def get_stock_buy_signal(
        self, symbol: str, next_earnings_date: str | None = None
    ) -> StockBuySignal:
        sym = symbol.strip().upper()
        # Reuse cached screener metrics if available for instant response
        for ck in ("screener:semi30", "screener:tech50", "screener:ai_devices", "screener:gamma10"):
            cached = self._cache.get(ck)
            if cached is not None:
                metrics_map, _ = cached
                if sym in metrics_map:
                    return evaluate_stock_buy_signal(
                        sym, metrics_map[sym], next_earnings_date=next_earnings_date
                    )

        # Otherwise fetch 1y daily history for this single ticker (cached 5 min)
        single_key = f"single_metrics:{sym}"
        m = self._cache.get(single_key)
        if m is None:
            metrics_map = await asyncio.to_thread(self._download_batch_sync, [sym], "1y")
            m = metrics_map.get(sym, TickerMetrics())
            self._cache.set(single_key, m, 300)

        return evaluate_stock_buy_signal(
            sym, m, next_earnings_date=next_earnings_date
        )

    async def get_gamma_strike(
        self, force_refresh: bool = False
    ) -> GammaStrikeResponse:
        metrics_map, updated_at = await self._get_metrics_cached(
            "screener:gamma10",
            GAMMA_STRIKE_TOP_10,
            period="1y",
            force_refresh=force_refresh,
        )

        items: list[GammaStrikeItem] = []
        for u in GAMMA_STRIKE_TOP_10:
            m = metrics_map.get(u.symbol, TickerMetrics())
            signal, label, tag, reasons, action, score = evaluate_gamma_strike(m)
            above_200 = (
                m.price > m.ma200
                if (m.price is not None and m.ma200 is not None)
                else None
            )
            below_bb = (
                m.price <= m.bb_lower
                if (m.price is not None and m.bb_lower is not None)
                else False
            )
            items.append(
                GammaStrikeItem(
                    symbol=u.symbol,
                    name=u.name,
                    role=u.role,
                    underlying=u.underlying,
                    price=m.price,
                    change_percent=m.change_percent,
                    ma50=m.ma50,
                    ma50_diff_pct=m.ma50_diff_pct,
                    ma200=m.ma200,
                    above_ma200=above_200,
                    rsi14=m.rsi14,
                    bb_lower=m.bb_lower,
                    below_bb_lower=below_bb,
                    drawdown_20d_pct=m.drawdown_20d_pct,
                    signal=signal,
                    signal_label=label,
                    strategy_tag=tag,
                    reasons=reasons,
                    suggested_action=action,
                    signal_score=score,
                    updated_at=updated_at,
                )
            )

        items.sort(key=lambda x: (-x.signal_score, x.rsi14 if x.rsi14 is not None else 999.0))

        return GammaStrikeResponse(
            protocol_name="Gamma Strike Protocol",
            market_status=get_market_status(),
            strike_count=sum(1 for i in items if i.signal == "STRIKE"),
            watch_count=sum(1 for i in items if i.signal == "WATCH"),
            wait_count=sum(1 for i in items if i.signal == "WAIT"),
            items=items,
            updated_at=updated_at,
        )

    async def get_ai_devices(
        self, force_refresh: bool = False
    ) -> AiDevicesResponse:
        metrics_map, updated_at = await self._get_metrics_cached(
            "screener:ai_devices",
            AI_DEVICES_UNIVERSE,
            period="6mo",
            force_refresh=force_refresh,
        )

        items: list[AiDeviceStockItem] = []
        for u in AI_DEVICES_UNIVERSE:
            m = metrics_map.get(u.symbol, TickerMetrics())
            is_surge = bool(
                m.vol_ratio is not None
                and m.vol_ratio >= 1.8
                and m.price is not None
                and (m.ma50 is None or m.price >= m.ma50)
            )
            items.append(
                AiDeviceStockItem(
                    symbol=u.symbol,
                    name=u.name,
                    category=u.category,
                    category_label=AI_DEVICE_CATEGORIES.get(u.category, u.category),
                    role=u.role,
                    price=m.price,
                    change_percent=m.change_percent,
                    change_1m_pct=m.change_1m_pct,
                    ma50=m.ma50,
                    ma50_diff_pct=m.ma50_diff_pct,
                    rsi14=m.rsi14,
                    vol_ratio=m.vol_ratio,
                    is_volume_surge=is_surge,
                    updated_at=updated_at,
                )
            )

        return AiDevicesResponse(
            categories=AI_DEVICE_CATEGORIES,
            market_status=get_market_status(),
            items=items,
            updated_at=updated_at,
        )


screener_service = ScreenerService()
