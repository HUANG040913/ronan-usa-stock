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
