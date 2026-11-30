from __future__ import annotations

import asyncio

from fastapi import APIRouter, Depends, HTTPException, Request

from app.auth import require_auth
from app.config import get_settings
from app.database import db_session
from app.models import PushSubscriptionCreate
from app.services.push_service import is_push_configured, send_push_to_all

router = APIRouter(
    prefix="/api/push",
    tags=["push"],
    dependencies=[Depends(require_auth)],
)


@router.get("/config")
def get_push_config() -> dict[str, object]:
    settings = get_settings()
    with db_session() as conn:
        sub_count = conn.execute("SELECT COUNT(*) FROM push_subscriptions").fetchone()[0]
    return {
        "configured": is_push_configured(),
        "public_key": settings.vapid_public_key.strip(),
        "subscription_count": sub_count,
    }


@router.post("/subscribe")
def subscribe(payload: PushSubscriptionCreate, request: Request) -> dict[str, bool]:
    ua = request.headers.get("user-agent", "")[:255]
    with db_session() as conn:
        conn.execute(
            """
            INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_agent)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(endpoint) DO UPDATE SET
                p256dh = excluded.p256dh,
                auth = excluded.auth,
                user_agent = excluded.user_agent
            """,
            (payload.endpoint, payload.keys.p256dh, payload.keys.auth, ua),
        )
    return {"subscribed": True}


@router.post("/unsubscribe")
def unsubscribe(payload: dict[str, str]) -> dict[str, bool]:
    endpoint = payload.get("endpoint", "")
    if endpoint:
        with db_session() as conn:
            conn.execute("DELETE FROM push_subscriptions WHERE endpoint = ?", (endpoint,))
    return {"unsubscribed": True}


@router.post("/test")
async def send_test_push() -> dict[str, int]:
    if not is_push_configured():
        raise HTTPException(
            status_code=400,
            detail="伺服器尚未設定 VAPID 金鑰，請先執行 scripts/generate_vapid.py 並填入 .env",
        )
    result = await asyncio.to_thread(
        send_push_to_all,
        "美股看盤推播測試",
        "太棒了！你的 iPhone PWA 已成功連線，之後到價提醒會從這裡即時通知你。",
        "/",
    )
    return result
