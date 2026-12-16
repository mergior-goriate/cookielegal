import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Organization, Site
from app.schemas import OrganizationCreate, OrganizationRead, SiteCreate, SiteRead

router = APIRouter(prefix="/api/v1", tags=["core resources"])


@router.post("/organizations", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def create_organization(payload: OrganizationCreate, db: Session = Depends(get_db)):
    # Authentication and membership ownership must be added before public exposure.
    organization = Organization(name=payload.name.strip())
    db.add(organization)
    db.commit()
    db.refresh(organization)
    return organization


@router.get("/organizations/{organization_id}", response_model=OrganizationRead)
def get_organization(organization_id: uuid.UUID, db: Session = Depends(get_db)):
    # Tenant authorization is intentionally a production blocker until auth middleware lands.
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
    db: Session = Depends(get_db),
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
    except Exception:
        db.rollback()
        raise HTTPException(status_code=409, detail="This domain is already registered for the organization")
    db.refresh(site)
    return site
