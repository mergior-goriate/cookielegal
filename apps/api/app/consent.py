import uuid
from datetime import datetime, timedelta
from hashlib import sha256
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, ValidationError
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert

from app.auth import CurrentUser, DbSession
from app.auth_limits import limit_request
from app.config import settings
from app.domain_verification import managed_site
from app.models import ConsentReceipt, Site, SiteConfig, utc_now
from app.routes import get_membership

router = APIRouter(prefix=settings.api_prefix, tags=["consent"])


class Policy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    language: Literal["en", "pt"] = "en"
    policy_version: str = Field(min_length=1, max_length=64, pattern=r"^[a-zA-Z0-9._-]+$")
    expires_days: int = Field(default=180, ge=1, le=365, strict=True)


class PublishedPolicy(Policy):
    version: int = Field(ge=1)


class Choices(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    necessary: Literal[True]
    preferences: StrictBool
    analytics: StrictBool
    advertising: StrictBool


class Submission(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: uuid.UUID
    config_version: int = Field(ge=1, le=2_147_483_647, strict=True)
    previous_event_id: uuid.UUID | None = None
    choices: Choices


class ReceiptEntry(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    config_version: int
    purposes_json: dict[str, bool]
    created_at: datetime
    expires_at: datetime
    withdrawn_at: datetime | None


private_site = "/organizations/{organization_id}/sites/{site_id}"


@router.post(f"{private_site}/consent-configurations", status_code=201)
def publish_configuration(
    organization_id: uuid.UUID, site_id: uuid.UUID, policy: Policy, user: CurrentUser, db: DbSession
) -> PublishedPolicy:
    site = managed_site(organization_id, site_id, user, db)
    if not site.is_verified:
        raise HTTPException(409, "Verify this domain before publishing a policy")
    newest = db.scalar(select(func.max(SiteConfig.version)).where(SiteConfig.site_id == site.id)) or 0
    version = newest + 1
    db.add(SiteConfig(site_id=site.id, version=version, config_json=policy.model_dump(), published_at=utc_now()))
    db.commit()
    return PublishedPolicy(**policy.model_dump(), version=version)


@router.get(f"{private_site}/consent-receipts")
def list_receipts(
    organization_id: uuid.UUID,
    site_id: uuid.UUID,
    user: CurrentUser,
    db: DbSession,
    offset: int = 0,
) -> list[ReceiptEntry]:
    get_membership(organization_id, user.id, db)
    if db.scalar(select(Site.id).where(Site.id == site_id, Site.organization_id == organization_id)) is None:
        raise HTTPException(404, "Website not found")
    if offset < 0 or offset > 100_000:
        raise HTTPException(422, "Invalid offset")
    receipts = db.scalars(
        select(ConsentReceipt).where(ConsentReceipt.site_id == site_id)
        .order_by(ConsentReceipt.created_at.desc(), ConsentReceipt.id.desc()).offset(offset).limit(50)
    )
    return [ReceiptEntry.model_validate(receipt) for receipt in receipts]


def public_site(site_id: uuid.UUID, request: Request, db: DbSession) -> Site:
    site = db.get(Site, site_id)
    if site is None or not site.is_verified:
        raise HTTPException(404, "Website not found")
    origin = request.headers.get("origin") or f"{request.url.scheme}://{request.url.netloc}"
    if origin != f"https://{site.canonical_domain}":
        raise HTTPException(403, "Origin not allowed for this website")
    return site


def public_headers(site: Site) -> dict[str, str]:
    return {
        "Access-Control-Allow-Origin": f"https://{site.canonical_domain}",
        "Cache-Control": "no-store",
        "Vary": "Origin",
    }


@router.get("/public/consent/{site_id}/configuration")
def get_configuration(site_id: uuid.UUID, request: Request, response: Response, db: DbSession) -> PublishedPolicy:
    site = public_site(site_id, request, db)
    config = db.scalar(
        select(SiteConfig).where(SiteConfig.site_id == site.id, SiteConfig.published_at.is_not(None))
        .order_by(SiteConfig.version.desc()).limit(1)
    )
    if config is None:
        raise HTTPException(404, "No published consent configuration", headers=public_headers(site))
    response.headers.update(public_headers(site))
    return PublishedPolicy(**config.config_json, version=config.version)


async def parse_submission(request: Request) -> Submission:
    # A short text body supports browser CORS without authorizing arbitrary preflight requests.
    if request.headers.get("content-type", "").partition(";")[0] != "text/plain":
        raise HTTPException(415, "Expected a plain-text JSON submission")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 2048:
            raise HTTPException(413, "Consent submission is too large")
        body.extend(chunk)
    try:
        return Submission.model_validate_json(body)
    except ValidationError:
        raise HTTPException(422, "Invalid consent submission") from None


def event_hash(site_id: uuid.UUID, event_id: uuid.UUID) -> str:
    return sha256(site_id.bytes + event_id.bytes).hexdigest()


@router.post("/public/consent/{site_id}", status_code=204)
def record_consent(
    site_id: uuid.UUID, request: Request, db: DbSession,
    payload: Annotated[Submission, Depends(parse_submission)],
) -> Response:
    site = public_site(site_id, request, db)
    headers = public_headers(site)
    host = request.client.host if request.client else "unknown"
    try:
        limit_request("consent:ip", f"{site.id}:{host}", 120)
        limit_request("consent:site", str(site.id), 1200)
    except HTTPException as exc:
        exc.headers = {**headers, **(exc.headers or {})}
        raise
    token_hash = event_hash(site.id, payload.event_id)
    previous_hash = event_hash(site.id, payload.previous_event_id) if payload.previous_event_id else None
    if previous_hash == token_hash:
        raise HTTPException(422, "Consent cannot supersede itself", headers=headers)
    config = db.scalar(
        select(SiteConfig).where(
            SiteConfig.site_id == site.id, SiteConfig.version == payload.config_version,
            SiteConfig.published_at.is_not(None),
        )
    )
    if config is None:
        raise HTTPException(409, "Unknown consent configuration", headers=headers)

    now = utc_now()
    fingerprint = sha256(payload.model_dump_json().encode()).hexdigest()
    policy = Policy.model_validate(config.config_json)
    values = insert(ConsentReceipt).values(
        site_id=site.id,
        config_version=config.version,
        consent_token_hash=token_hash,
        purposes_json=payload.choices.model_dump(),
        created_at=now,
        expires_at=now + timedelta(days=policy.expires_days),
        request_fingerprint=fingerprint,
    )
    inserted = db.scalar(
        values.on_conflict_do_nothing(index_elements=[ConsentReceipt.consent_token_hash])
        .returning(ConsentReceipt.id)
    )
    if inserted is None:
        existing = db.scalar(select(ConsentReceipt).where(ConsentReceipt.consent_token_hash == token_hash))
        if existing is None or existing.request_fingerprint != fingerprint:
            raise HTTPException(409, "Conflicting consent submission", headers=headers)
    elif previous_hash:
        changed = db.execute(
            update(ConsentReceipt).where(
                ConsentReceipt.site_id == site.id, ConsentReceipt.consent_token_hash == previous_hash,
            ).values(withdrawn_at=func.coalesce(ConsentReceipt.withdrawn_at, now)).returning(ConsentReceipt.id)
        ).scalar_one_or_none()
        if changed is None:
            db.rollback()
            raise HTTPException(409, "Previous consent is unavailable", headers=headers)
    db.commit()
    return Response(status_code=204, headers=headers)
