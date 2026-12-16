from fastapi import FastAPI
from app.config import settings

app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="CookieLegal API — initial engineering foundation",
)


@app.get("/health", tags=["operations"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "cookielegal-api", "environment": settings.app_env}


@app.get("/ready", tags=["operations"])
async def ready() -> dict[str, str]:
    # Replace with database and Redis connectivity checks before production.
    return {"status": "ready"}
