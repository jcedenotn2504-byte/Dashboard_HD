from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "HD-REQUEST")
    environment: str = os.getenv("ENVIRONMENT", "development")
    database_url: str = os.getenv(
        "DATABASE_URL",
        "postgresql+psycopg2://hd_request:hd_request@localhost:5432/hd_request",
    )
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    jwt_secret_key: str = os.getenv("JWT_SECRET_KEY", "change-this-hd-request-secret")
    jwt_expiration_minutes: int = int(os.getenv("JWT_EXPIRATION_MINUTES", "480"))
    default_admin_username: str = os.getenv("DEFAULT_ADMIN_USERNAME", "admin")
    default_admin_password: str = os.getenv("DEFAULT_ADMIN_PASSWORD", "admin123")
    https_redirect_enabled: bool = os.getenv("HTTPS_REDIRECT_ENABLED", "false").lower() == "true"
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
        ).split(",")
        if origin.strip()
    )
    agent_offline_seconds: int = int(os.getenv("AGENT_OFFLINE_SECONDS", "90"))


settings = Settings()
