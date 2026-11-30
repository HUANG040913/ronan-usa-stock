from __future__ import annotations

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.models import MarketSession, MarketStatusResponse

ET_TZ = ZoneInfo("America/New_York")
TAIPEI_TZ = ZoneInfo("Asia/Taipei")

SESSION_LABELS: dict[MarketSession, str] = {
    "PRE": "盤前交易",
    "REGULAR": "美股盤中",
    "POST": "盤後交易",
    "CLOSED": "美股休市",
}


def _nth_weekday(year: int, month: int, weekday: int, n: int) -> date:
    """Return the nth occurrence (1-indexed) of weekday (Mon=0..Sun=6) in year/month."""
    first = date(year, month, 1)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + (n - 1) * 7)


def _last_weekday(year: int, month: int, weekday: int) -> date:
    if month == 12:
        last = date(year, 12, 31)
    else:
        last = date(year, month + 1, 1) - timedelta(days=1)
    offset = (last.weekday() - weekday) % 7
    return last - timedelta(days=offset)


def _observed(d: date) -> date:
    if d.weekday() == 5:  # Saturday -> Friday
        return d - timedelta(days=1)
    if d.weekday() == 6:  # Sunday -> Monday
        return d + timedelta(days=1)
    return d


def _good_friday(year: int) -> date:
    # Anonymous Gregorian Easter algorithm
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = ((h + l - 7 * m + 114) % 31) + 1
    return date(year, month, day) - timedelta(days=2)


def us_market_holidays(year: int) -> set[date]:
    return {
        _observed(date(year, 1, 1)),          # New Year's Day
        _nth_weekday(year, 1, 0, 3),          # MLK Jr. Day
        _nth_weekday(year, 2, 0, 3),          # Presidents' Day
        _good_friday(year),                   # Good Friday
        _last_weekday(year, 5, 0),            # Memorial Day
        _observed(date(year, 6, 19)),         # Juneteenth
        _observed(date(year, 7, 4)),          # Independence Day
        _nth_weekday(year, 9, 0, 1),          # Labor Day
        _nth_weekday(year, 11, 3, 4),         # Thanksgiving
        _observed(date(year, 12, 25)),        # Christmas
    }


def is_us_trading_day(d: date) -> bool:
    if d.weekday() >= 5:
        return False
    return d not in us_market_holidays(d.year)


def get_market_status(now_utc: datetime | None = None) -> MarketStatusResponse:
    now = now_utc.astimezone(ET_TZ) if now_utc else datetime.now(ET_TZ)
    now_tpe = now.astimezone(TAIPEI_TZ)

    trading_day = is_us_trading_day(now.date())
    t = now.time()

    session: MarketSession
    if not trading_day:
        session = "CLOSED"
    elif time(4, 0) <= t < time(9, 30):
        session = "PRE"
    elif time(9, 30) <= t < time(16, 0):
        session = "REGULAR"
    elif time(16, 0) <= t < time(20, 0):
        session = "POST"
    else:
        session = "CLOSED"

    return MarketStatusResponse(
        session=session,
        label_zh=SESSION_LABELS[session],
        et_time=now.strftime("%Y-%m-%d %H:%M ET"),
        taipei_time=now_tpe.strftime("%Y-%m-%d %H:%M 台北"),
        is_trading_day=trading_day,
    )
