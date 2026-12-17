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


def limit_auth(request: Request, action: str, email: str) -> None:
    host = request.client.host if request.client else "unknown"
    subjects = [("ip", host, 10 if action == "register" else 60)]
    if action == "login":
        subjects.append(("account", email, 15))

    for kind, subject, maximum in subjects:
        digest = hmac.new(
            settings.secret_key.encode(), subject.encode(), sha256
        ).hexdigest()
        try:
            count = cast(int, redis_client.eval(
                _increment, 1, f"auth:{action}:{kind}:{digest}", str(_window_seconds)
            ))
        except RedisError:
            raise HTTPException(503, "Authentication temporarily unavailable") from None
        if count > maximum:
            raise HTTPException(429, "Too many attempts", headers={"Retry-After": str(_window_seconds)})
