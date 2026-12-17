from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.auth import router as auth_router
from app.cache import redis_client
from app.config import settings
from app.consent import router as consent_router
from app.db import engine
from app.domain_verification import router as domain_router
from app.routes import router
from app.scans import router as scan_router

app = FastAPI(
    title=settings.app_name,
    version="0.3.0",
    description="CookieLegal API — multi-tenant SaaS foundation",
    docs_url="/docs" if settings.app_env != "production" else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.app_env != "production" else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)
app.include_router(auth_router)
app.include_router(router)
app.include_router(domain_router)
app.include_router(consent_router)
app.include_router(scan_router)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    issues = [
        {"loc": issue["loc"], "type": issue["type"], "msg": issue["msg"]}
        for issue in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": issues})


@app.get("/health", tags=["operations"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "cookielegal-api", "environment": settings.app_env}


@app.get("/ready", tags=["operations"], response_model=None)
def ready() -> dict[str, str] | JSONResponse:
    checks: dict[str, str] = {}
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except SQLAlchemyError:
        checks["database"] = "error"

    try:
        redis_client.ping()
        checks["redis"] = "ok"
    except RedisError:
        checks["redis"] = "error"

    healthy = all(value == "ok" for value in checks.values())
    payload = {"status": "ready" if healthy else "degraded", **checks}
    return payload if healthy else JSONResponse(status_code=503, content=payload)
