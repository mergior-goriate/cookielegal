import secrets
from uuid import uuid4

import jwt
import pytest

from app.config import Settings, settings
from app.security import create_access_token, decode_access_token, hash_password, verify_password


def test_password_hash_verifies_only_matching_password() -> None:
    encoded = hash_password("a-long-test-password")
    assert encoded != "a-long-test-password"
    assert verify_password("a-long-test-password", encoded)
    assert not verify_password("wrong-password", encoded)


def test_access_token_round_trip() -> None:
    user_id = uuid4()
    assert decode_access_token(create_access_token(user_id)) == user_id


def test_refresh_token_type_is_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "secret_key", secrets.token_urlsafe(32))
    token = jwt.encode(
        {"sub": str(uuid4()), "type": "refresh", "iat": 1, "exp": 4_000_000_000},
        settings.secret_key,
        algorithm="HS256",
    )
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(token)


@pytest.mark.parametrize("secret", ["short", "x" * 40, "replace-with-at-least-32-random-bytes"])
def test_production_rejects_placeholder_keys(secret: str) -> None:
    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(app_env=" Production ", secret_key=secret, cors_origins="https://app.example.com")


def test_production_rejects_unrestricted_cors() -> None:
    key = secrets.token_urlsafe(32)
    with pytest.raises(ValueError, match="CORS"):
        Settings(app_env="production", secret_key=key, cors_origins="*")
    config = Settings(app_env="production", secret_key=key, cors_origins="https://app.example.com")
    assert config.allowed_origins == ["https://app.example.com"]
