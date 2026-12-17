from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth import router as auth_router
from app.config import settings
from app.db import engine
from app.routes import router

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    description="CookieLegal API — multi-tenant SaaS foundation",
    docs_url="/docs" if settings.app_env != "production" else None,
    redoc_url=None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)
app.include_router(auth_router)
app.include_router(router)


@app.get("/health", tags=["operations"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "cookielegal-api", "environment": settings.app_env}


@app.get("/ready", tags=["operations"])
async def ready():
    checks: dict[str, str] = {}
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except SQLAlchemyError:
        checks["database"] = "error"

    client = Redis.from_url(settings.redis_url, socket_connect_timeout=2, socket_timeout=2)
    try:
        client.ping()
        checks["redis"] = "ok"
    except RedisError:
        checks["redis"] = "error"
    finally:
        client.close()

    healthy = all(value == "ok" for value in checks.values())
    payload = {"status": "ready" if healthy else "degraded", **checks}
    return payload if healthy else JSONResponse(status_code=503, content=payload)
