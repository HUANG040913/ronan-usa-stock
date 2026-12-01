from __future__ import annotations

import os
import tempfile
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.models import CandlePoint, StockQuote
from app.services.alert_worker import evaluate_alert
from app.services.indicators import compute_indicators
from app.services.market_hours import get_market_status


def test_market_hours_sessions():
    # 2026-06-10 is a Wednesday during EDT (UTC-4)
    # 08:00 ET = 12:00 UTC -> PRE
    assert get_market_status(datetime(2026, 6, 10, 12, 0, tzinfo=timezone.utc)).session == "PRE"
    # 10:30 ET = 14:30 UTC -> REGULAR
    assert get_market_status(datetime(2026, 6, 10, 14, 30, tzinfo=timezone.utc)).session == "REGULAR"
    # 17:00 ET = 21:00 UTC -> POST
    assert get_market_status(datetime(2026, 6, 10, 21, 0, tzinfo=timezone.utc)).session == "POST"
    # 21:30 ET = 01:30 UTC next day -> CLOSED
    assert get_market_status(datetime(2026, 6, 11, 1, 30, tzinfo=timezone.utc)).session == "CLOSED"
    # Saturday -> CLOSED
    assert get_market_status(datetime(2026, 6, 13, 15, 0, tzinfo=timezone.utc)).session == "CLOSED"
    # Christmas 2026-12-25 (Friday) -> CLOSED
    assert get_market_status(datetime(2026, 12, 25, 16, 0, tzinfo=timezone.utc)).session == "CLOSED"


def test_compute_indicators_and_warmup_slice():
    base_ts = 1_700_000_000
    candles = [
        CandlePoint(
            time=base_ts + i * 86400,
            open=100.0 + i * 0.5,
            high=101.0 + i * 0.5,
            low=99.0 + i * 0.5,
            close=100.0 + i * 0.5 + (1.0 if i % 2 == 0 else -0.3),
            volume=1_000_000,
        )
        for i in range(80)
    ]

    min_time = base_ts + 60 * 86400
    ind = compute_indicators(candles, min_time=min_time)

    # All 20 visible days should already have MA5, MA20, MA60, RSI14, and MACD populated
    assert len(ind.ma5) == 20
    assert len(ind.ma20) == 20
    assert len(ind.ma60) == 20
    assert len(ind.rsi14) == 20
    assert len(ind.macd) == 20
    assert all(0.0 <= p.value <= 100.0 for p in ind.rsi14)


def test_evaluate_alert_regular_and_extended():
    quote = StockQuote(
        symbol="NVDA",
        name="NVIDIA",
        price=130.0,
        previous_close=125.0,
        change=5.0,
        change_percent=4.0,
        market_state="POST",
        extended_price=136.0,
        extended_change=6.0,
        extended_change_percent=4.62,
        extended_session="POST",
        updated_at=datetime.now(timezone.utc).isoformat(),
    )

    # Extended enabled -> triggers at 136 >= 135
    hit, price, sess = evaluate_alert("price_above", 135.0, True, quote)
    assert hit is True
    assert price == 136.0
    assert sess == "POST"

    # Extended disabled -> uses regular price 130 < 135 -> does not trigger
    hit2, price2, _ = evaluate_alert("price_above", 135.0, False, quote)
    assert hit2 is False
    assert price2 == 130.0

    # Percentage gain from prev_close (125 -> 136 = +8.8%)
    hit3, _, _ = evaluate_alert("change_pct_above", 8.0, True, quote)
    assert hit3 is True


@pytest.fixture
def api_client(monkeypatch):
    with tempfile.TemporaryDirectory() as tmpdir:
        db_file = os.path.join(tmpdir, "test.db")
        monkeypatch.setenv("DB_PATH", db_file)
        monkeypatch.setenv("APP_PASSWORD", "123456")
        monkeypatch.setenv("APP_SECRET_KEY", "unit-test-secret")
        monkeypatch.setenv("ENABLE_SCHEDULER", "false")
        get_settings.cache_clear()

        from app.main import app

        with TestClient(app) as client:
            yield client
        get_settings.cache_clear()


def test_auth_and_alerts_and_push_crud(api_client: TestClient):
    # Health is public
    assert api_client.get("/api/health").status_code == 200

    # Protected routes require auth
    assert api_client.get("/api/alerts").status_code == 401

    # Wrong password rejected
    assert api_client.post("/api/auth/login", json={"password": "wrong"}).status_code == 401

    # Correct password sets session cookie
    res = api_client.post("/api/auth/login", json={"password": "123456"})
    assert res.status_code == 200
    assert res.json()["authenticated"] is True

    # Create, list, toggle, delete alert
    created = api_client.post(
        "/api/alerts",
        json={
            "symbol": "aapl",
            "condition": "price_above",
            "target_value": 250.5,
            "include_extended": True,
            "repeat_mode": "once",
            "note": "突破買點",
        },
    )
    assert created.status_code == 201
    alert = created.json()
    assert alert["symbol"] == "AAPL"
    assert alert["is_active"] is True

    alerts = api_client.get("/api/alerts").json()
    assert len(alerts) == 1

    patched = api_client.patch(f"/api/alerts/{alert['id']}", json={"is_active": False})
    assert patched.status_code == 200
    assert patched.json()["is_active"] is False

    deleted = api_client.delete(f"/api/alerts/{alert['id']}")
    assert deleted.status_code == 200

    # Push subscription roundtrip
    sub = api_client.post(
        "/api/push/subscribe",
        json={
            "endpoint": "https://web.push.apple.com/test-sub-1",
            "keys": {"p256dh": "abc", "auth": "xyz"},
        },
    )
    assert sub.status_code == 200
    cfg = api_client.get("/api/push/config").json()
    assert cfg["subscription_count"] == 1

    unsub = api_client.post(
        "/api/push/unsubscribe",
        json={"endpoint": "https://web.push.apple.com/test-sub-1"},
    )
    assert unsub.status_code == 200
    assert api_client.get("/api/push/config").json()["subscription_count"] == 0


def test_gamma_strike_hybrid_signals():
    from app.services.screener import TickerMetrics, evaluate_gamma_strike

    # Strategy A: Above MA200, pullback near MA50, RSI <= 40 -> STRIKE
    sig_a, _, tag_a, _, _, score_a = evaluate_gamma_strike(
        TickerMetrics(
            price=101.0,
            ma50=100.0,
            ma50_diff_pct=1.0,
            ma200=90.0,
            rsi14=38.0,
            bb_lower=94.0,
            drawdown_20d_pct=-8.0,
        )
    )
    assert sig_a == "STRIKE"
    assert "策略A" in tag_a
    assert score_a >= 80

    # Strategy B heavy panic: RSI <= 28 and 20D drawdown <= -20% -> STRIKE
    sig_b, _, tag_b, _, _, score_b = evaluate_gamma_strike(
        TickerMetrics(
            price=40.0,
            ma50=52.0,
            ma50_diff_pct=-23.1,
            ma200=55.0,
            rsi14=24.5,
            bb_lower=41.0,
            drawdown_20d_pct=-24.0,
        )
    )
    assert sig_b == "STRIKE"
    assert "策略B" in tag_b
    assert score_b >= 90

    # Watch zone: below MA50 & RSI 44 -> WATCH
    sig_w, _, _, _, _, _ = evaluate_gamma_strike(
        TickerMetrics(
            price=95.0,
            ma50=100.0,
            ma50_diff_pct=-5.0,
            ma200=90.0,
            rsi14=44.0,
            bb_lower=88.0,
            drawdown_20d_pct=-9.0,
        )
    )
    assert sig_w == "WATCH"

    # Wait zone: overheated RSI 74 -> WAIT
    sig_wait, _, _, reasons, _, _ = evaluate_gamma_strike(
        TickerMetrics(
            price=120.0,
            ma50=100.0,
            ma50_diff_pct=20.0,
            ma200=85.0,
            rsi14=74.0,
            bb_lower=95.0,
            drawdown_20d_pct=-0.5,
        )
    )
    assert sig_wait == "WAIT"
    assert any("過熱" in r for r in reasons)


def test_screener_metrics_and_universes():
    import pandas as pd
    from app.data.universes import AI_DEVICES_UNIVERSE, GAMMA_STRIKE_TOP_10, SEMI_TOP_30, TECH_TOP_50
    from app.services.screener import compute_ticker_metrics

    assert len(TECH_TOP_50) == 50
    assert len(SEMI_TOP_30) == 30
    assert len(GAMMA_STRIKE_TOP_10) == 10
    assert len(AI_DEVICES_UNIVERSE) >= 24

    closes = pd.Series([100.0 + i * 0.4 for i in range(60)])
    volumes = pd.Series([1_000_000.0] * 59 + [2_500_000.0])
    m = compute_ticker_metrics(closes, volumes)
    assert m.price == round(100.0 + 59 * 0.4, 2)
    assert m.ma50 is not None
    assert m.rsi14 is not None and m.rsi14 > 70.0
    assert m.vol_ratio == 2.5


def test_stock_buy_signal_differentiated_thresholds():
    from app.services.screener import TickerMetrics, evaluate_stock_buy_signal

    # -4.0% from MA50: Semi allows -5%..+2.5% -> PULLBACK; Tech allows -3%..+2% -> NONE
    metrics = TickerMetrics(
        price=96.0,
        ma50=100.0,
        ma50_diff_pct=-4.0,
        ma200=85.0,
        rsi14=42.0,
        bb_lower=92.0,
    )
    semi_sig = evaluate_stock_buy_signal("NVDA", metrics, profile="semi")
    tech_sig = evaluate_stock_buy_signal("MSFT", metrics, profile="tech")
    assert semi_sig.signal == "PULLBACK"
    assert tech_sig.signal == "NONE"

    # Oversold above MA200 -> OVERSOLD (優質急殺)
    dip_bull = evaluate_stock_buy_signal(
        "AAPL",
        TickerMetrics(
            price=180.0,
            ma50=200.0,
            ma50_diff_pct=-10.0,
            ma200=170.0,
            rsi14=29.0,
            bb_lower=182.0,
        ),
        profile="tech",
    )
    assert dip_bull.signal == "OVERSOLD"
    assert dip_bull.signal_label == "優質急殺"

    # Oversold below MA200 -> OVERSOLD_WEAK (弱勢反彈)
    dip_bear = evaluate_stock_buy_signal(
        "INTC",
        TickerMetrics(
            price=20.0,
            ma50=25.0,
            ma50_diff_pct=-20.0,
            ma200=28.0,
            rsi14=27.0,
            bb_lower=21.0,
        ),
        profile="semi",
    )
    assert dip_bear.signal == "OVERSOLD_WEAK"
    assert dip_bear.signal_label == "弱勢反彈"

