import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.db import get_db
from app.models import Organization, Site
from app.schemas import OrganizationCreate, OrganizationRead, SiteCreate, SiteRead


def development_only() -> None:
    # These bootstrap endpoints are deliberately disabled in production until
    # authenticated tenant-scoped authorization is implemented.
    if settings.app_env == "production":
        raise HTTPException(status_code=503, detail="Resource API is not enabled before authentication is configured")


router = APIRouter(
    prefix="/api/v1",
    tags=["core resources"],
    dependencies=[Depends(development_only)],
)


@router.post("/organizations", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def create_organization(payload: OrganizationCreate, db: Annotated[Session, Depends(get_db)]):
    organization = Organization(name=payload.name.strip())
    db.add(organization)
    db.commit()
    db.refresh(organization)
    return organization


@router.get("/organizations/{organization_id}", response_model=OrganizationRead)
def get_organization(organization_id: uuid.UUID, db: Annotated[Session, Depends(get_db)]):
    organization = db.scalar(select(Organization).where(Organization.id == organization_id))
    if organization is None:
        raise HTTPException(status_code=404, detail="Organization not found")
    return organization


@router.post(
    "/organizations/{organization_id}/sites",
    response_model=SiteRead,
    status_code=status.HTTP_201_CREATED,
)
def create_site(
    organization_id: uuid.UUID,
    payload: SiteCreate,
    db: Annotated[Session, Depends(get_db)],
):
    organization = db.get(Organization, organization_id)
    if organization is None:
        raise HTTPException(status_code=404, detail="Organization not found")

    domain = payload.domain.lower().rstrip(".")
    site = Site(
        organization_id=organization_id,
        name=payload.name.strip(),
        canonical_domain=domain,
    )
    db.add(site)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="This domain is already registered for the organization") from exc
    db.refresh(site)
    return site
