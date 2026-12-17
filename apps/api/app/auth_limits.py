import hmac
from hashlib import sha256
from typing import cast

from fastapi import HTTPException, Request
from redis.exceptions import RedisError

from app.cache import redis_client
from app.config import settings

_window_seconds = 60
_increment = """
local count = redis.call('INCR', KEYS[1])
if count == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count
"""


def limit_request(scope: str, subject: str, maximum: int) -> None:
    digest = hmac.new(settings.secret_key.encode(), subject.encode(), sha256).hexdigest()
    try:
        count = cast(int, redis_client.eval(
            _increment, 1, f"ratelimit:{scope}:{digest}", str(_window_seconds)
        ))
    except RedisError:
        raise HTTPException(503, "Service temporarily unavailable") from None
    if count > maximum:
        raise HTTPException(429, "Too many attempts", headers={"Retry-After": str(_window_seconds)})


def limit_auth(request: Request, action: str, email: str) -> None:
    host = request.client.host if request.client else "unknown"
    ip_maximum = {"register": 10, "login": 60, "password-change": 30}[action]
    limit_request(f"auth:{action}:ip", host, ip_maximum)
    account_maximum = {"login": 15, "password-change": 5}.get(action)
    if account_maximum is not None:
        limit_request(f"auth:{action}:account", email, account_maximum)
