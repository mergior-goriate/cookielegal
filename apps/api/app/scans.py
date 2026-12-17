import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.auth import CurrentUser, DbSession
from app.auth_limits import limit_request
from app.config import settings
from app.domain_verification import managed_site
from app.models import Scan, ScanFinding, ScanPage, Site
from app.routes import get_membership

router = APIRouter(prefix=settings.api_prefix, tags=["website scans"])
scan_path = "/organizations/{organization_id}/sites/{site_id}/scans"


class ScanInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    status: str
    created_at: datetime
    started_at: datetime | None
    completed_at: datetime | None


class PageInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    url: str
    status_code: int | None
    scanned_at: datetime


class FindingInfo(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    page_url: str
    name: str
    domain: str | None
    category: str
    confidence: float
    evidence_json: dict


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")
    category: Literal["necessary", "preferences", "analytics", "advertising", "unclassified"]


class ScanReport(ScanInfo):
    pages: list[PageInfo]
    findings: list[FindingInfo]


def check_site(organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession) -> None:
    get_membership(organization_id, user.id, db)
    if db.scalar(select(Site.id).where(Site.id == site_id, Site.organization_id == organization_id)) is None:
        raise HTTPException(404, "Website not found")


@router.post(scan_path, response_model=ScanInfo, status_code=202)
def queue_scan(organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Scan:
    site = managed_site(organization_id, site_id, user, db)
    if not site.is_verified:
        raise HTTPException(409, "Verify this domain before starting an audit")
    limit_request("scanner:organization", str(organization_id), 10)
    if db.scalar(select(Scan.id).where(Scan.site_id == site.id, Scan.status.in_(("queued", "running"))).limit(1)):
        raise HTTPException(409, "An audit is already in progress for this website")
    scan = Scan(site_id=site.id)
    db.add(scan)
    db.commit()
    return scan


@router.get(scan_path, response_model=list[ScanInfo])
def list_scans(
    organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession,
    offset: int = Query(0, ge=0, le=100_000),
) -> list[Scan]:
    check_site(organization_id, site_id, user, db)
    return list(db.scalars(
        select(Scan).where(Scan.site_id == site_id).order_by(Scan.created_at.desc(), Scan.id).offset(offset).limit(30)
    ))


@router.get(f"{scan_path}/{{scan_id}}")
def get_scan(
    organization_id: uuid.UUID, site_id: uuid.UUID, scan_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> ScanReport:
    check_site(organization_id, site_id, user, db)
    scan = db.scalar(select(Scan).where(Scan.id == scan_id, Scan.site_id == site_id))
    if scan is None:
        raise HTTPException(404, "Audit not found")
    pages = db.scalars(select(ScanPage).where(ScanPage.scan_id == scan.id).order_by(ScanPage.url))
    findings = db.scalars(select(ScanFinding).where(ScanFinding.scan_id == scan.id).order_by(ScanFinding.page_url, ScanFinding.name))
    return ScanReport(
        **ScanInfo.model_validate(scan).model_dump(),
        pages=[PageInfo.model_validate(page) for page in pages],
        findings=[FindingInfo.model_validate(finding) for finding in findings],
    )


@router.patch(f"{scan_path}/{{scan_id}}/findings/{{finding_id}}", response_model=FindingInfo)
def review_finding(
    organization_id: uuid.UUID, site_id: uuid.UUID, scan_id: uuid.UUID, finding_id: uuid.UUID,
    review: Review, user: CurrentUser, db: DbSession,
) -> ScanFinding:
    managed_site(organization_id, site_id, user, db)
    finding = db.scalar(
        select(ScanFinding).join(Scan, Scan.id == ScanFinding.scan_id)
        .where(ScanFinding.id == finding_id, Scan.id == scan_id, Scan.site_id == site_id)
    )
    if finding is None:
        raise HTTPException(404, "Finding not found")
    finding.category = review.category
    finding.evidence_json = {**finding.evidence_json, "classification_source": "manual"}
    db.commit()
    return finding
