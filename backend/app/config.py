from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_domain: str = "localhost"
    app_password: str = ""
    app_secret_key: str = "dev-insecure-secret-change-in-prod"

    db_path: str = "/data/stock.db"

    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = "mailto:admin@localhost"

    finnhub_api_key: str = ""

    alert_check_interval_seconds: int = 60
    quote_cache_ttl_seconds: int = 20
    fundamentals_cache_ttl_seconds: int = 21600
    enable_scheduler: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
