from __future__ import annotations

import math
import pandas as pd

from app.models import (
    CandlePoint,
    ChartIndicators,
    IndicatorPoint,
    MacdPoint,
)


def _valid(v: float) -> bool:
    return not (math.isnan(v) or math.isinf(v))


def _series_to_points(
    times: list[int],
    series: pd.Series,
    min_time: int | None = None,
    digits: int = 4,
) -> list[IndicatorPoint]:
    points: list[IndicatorPoint] = []
    for t, val in zip(times, series.tolist()):
        if min_time is not None and t < min_time:
            continue
        if val is not None and _valid(float(val)):
            points.append(IndicatorPoint(time=t, value=round(float(val), digits)))
    return points


def compute_indicators(
    candles: list[CandlePoint],
    min_time: int | None = None,
) -> ChartIndicators:
    """Compute MA(5, 20, 60, 200), Wilder's RSI(14), and MACD(12, 26, 9)."""
    if not candles:
        return ChartIndicators()

    times = [c.time for c in candles]
    closes = pd.Series([c.close for c in candles], dtype="float64")

    ma5 = closes.rolling(window=5, min_periods=5).mean()
    ma20 = closes.rolling(window=20, min_periods=20).mean()
    ma60 = closes.rolling(window=60, min_periods=60).mean()
    ma200 = closes.rolling(window=200, min_periods=200).mean()

    # Wilder's RSI(14)
    delta = closes.diff()
    gain = delta.clip(lower=0.0)
    loss = -delta.clip(upper=0.0)
    avg_gain = gain.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    avg_loss = loss.ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    rs = avg_gain / avg_loss.replace(0.0, float("nan"))
    rsi14 = 100.0 - (100.0 / (1.0 + rs))
    # When avg_loss == 0 and avg_gain > 0, RSI is 100; when both 0, RSI is 50
    rsi14 = rsi14.where(avg_loss != 0.0, other=100.0)
    rsi14 = rsi14.where(~((avg_loss == 0.0) & (avg_gain == 0.0)), other=50.0)
    # Enforce min_periods warmup mask
    rsi14.iloc[:14] = float("nan")

    # MACD(12, 26, 9)
    ema12 = closes.ewm(span=12, adjust=False, min_periods=12).mean()
    ema26 = closes.ewm(span=26, adjust=False, min_periods=26).mean()
    macd_line = ema12 - ema26
    signal_line = macd_line.ewm(span=9, adjust=False, min_periods=9).mean()
    hist_line = macd_line - signal_line

    macd_points: list[MacdPoint] = []
    for t, m, s, h in zip(
        times, macd_line.tolist(), signal_line.tolist(), hist_line.tolist()
    ):
        if min_time is not None and t < min_time:
            continue
        if (
            m is not None
            and s is not None
            and h is not None
            and _valid(float(m))
            and _valid(float(s))
            and _valid(float(h))
        ):
            macd_points.append(
                MacdPoint(
                    time=t,
                    macd=round(float(m), 4),
                    signal=round(float(s), 4),
                    histogram=round(float(h), 4),
                )
            )

    return ChartIndicators(
        ma5=_series_to_points(times, ma5, min_time=min_time, digits=2),
        ma20=_series_to_points(times, ma20, min_time=min_time, digits=2),
        ma60=_series_to_points(times, ma60, min_time=min_time, digits=2),
        ma200=_series_to_points(times, ma200, min_time=min_time, digits=2),
        rsi14=_series_to_points(times, rsi14, min_time=min_time, digits=2),
        macd=macd_points,
    )
