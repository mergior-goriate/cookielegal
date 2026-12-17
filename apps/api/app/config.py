from typing import Self
from urllib.parse import urlsplit

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "CookieLegal"
    app_env: str = "development"
    api_prefix: str = "/api/v1"
    database_url: str = "postgresql+psycopg://cookielegal:change-me@localhost:5432/cookielegal"
    redis_url: str = "redis://localhost:6379/0"
    secret_key: str = "development-only-change-me"
    cors_origins: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", hide_input_in_errors=True)

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @model_validator(mode="after")
    def validate_production_security(self) -> Self:
        self.app_env = self.app_env.strip().lower()
        if self.app_env == "production":
            secret = self.secret_key
            placeholders = {"replace-with-at-least-32-random-bytes", "development-only-change-me"}
            if len(secret.encode()) < 32 or len(set(secret)) < 12 or secret in placeholders:
                raise ValueError("Production requires a randomly generated SECRET_KEY of at least 32 bytes")
            for origin in self.allowed_origins:
                url = urlsplit(origin)
                if (
                    url.scheme != "https" or not url.hostname or url.username is not None
                    or url.path or url.query or url.fragment or "*" in origin
                ):
                    raise ValueError("Production CORS requires explicit HTTPS origins without paths")
        return self


settings = Settings()
