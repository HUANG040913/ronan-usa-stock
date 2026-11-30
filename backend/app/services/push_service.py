from __future__ import annotations

import json
import logging

from pywebpush import WebPushException, webpush

from app.config import get_settings
from app.database import db_session

logger = logging.getLogger(__name__)


def is_push_configured() -> bool:
    settings = get_settings()
    return bool(settings.vapid_public_key.strip() and settings.vapid_private_key.strip())


def send_push_to_all(title: str, body: str, url: str = "/") -> dict[str, int]:
    """Broadcast a Web Push notification to all subscribed devices (including iOS PWA)."""
    settings = get_settings()
    if not is_push_configured():
        logger.warning("Web Push skipped: VAPID keys are not configured.")
        return {"sent": 0, "failed": 0, "removed": 0}

    payload = json.dumps(
        {
            "title": title,
            "body": body,
            "url": url,
        },
        ensure_ascii=False,
    )

    with db_session() as conn:
        subs = conn.execute(
            "SELECT id, endpoint, p256dh, auth FROM push_subscriptions"
        ).fetchall()

    sent = 0
    failed = 0
    stale_ids: list[int] = []

    for sub in subs:
        subscription_info = {
            "endpoint": sub["endpoint"],
            "keys": {
                "p256dh": sub["p256dh"],
                "auth": sub["auth"],
            },
        }
        try:
            webpush(
                subscription_info=subscription_info,
                data=payload,
                vapid_private_key=settings.vapid_private_key,
                vapid_claims={"sub": settings.vapid_subject},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub["id"])
            else:
                failed += 1
                logger.warning("WebPush failed (status=%s): %s", status_code, exc)
        except Exception as exc:
            failed += 1
            logger.warning("Unexpected WebPush error: %s", exc)

    if stale_ids:
        with db_session() as conn:
            conn.executemany(
                "DELETE FROM push_subscriptions WHERE id = ?",
                [(sid,) for sid in stale_ids],
            )

    return {"sent": sent, "failed": failed, "removed": len(stale_ids)}
