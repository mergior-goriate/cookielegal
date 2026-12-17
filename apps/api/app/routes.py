import uuid

from fastapi import APIRouter, HTTPException, status
from psycopg.errors import UniqueViolation
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.auth import CurrentUser, DbSession
from app.config import settings
from app.models import Membership, MembershipRole, Organization, Site
from app.schemas import OrganizationCreate, OrganizationRead, SiteCreate, SiteRead

router = APIRouter(prefix=settings.api_prefix, tags=["core resources"])


def get_membership(organization_id: uuid.UUID, user_id: uuid.UUID, db: DbSession) -> Membership:
    membership = db.scalar(
        select(Membership).where(
            Membership.organization_id == organization_id, Membership.user_id == user_id
        )
    )
    if membership is None:
        raise HTTPException(404, "Organization not found")
    return membership


@router.get("/organizations", response_model=list[OrganizationRead])
def list_organizations(user: CurrentUser, db: DbSession) -> list[Organization]:
    statement = (
        select(Organization)
        .join(Membership)
        .where(Membership.user_id == user.id)
        .order_by(Organization.created_at, Organization.id)
    )
    return list(db.scalars(statement))


@router.post("/organizations", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def create_organization(payload: OrganizationCreate, user: CurrentUser, db: DbSession) -> Organization:
    organization = Organization(name=payload.name)
    db.add(organization)
    db.flush()
    db.add(Membership(organization_id=organization.id, user_id=user.id, role=MembershipRole.OWNER))
    db.commit()
    return organization


@router.get("/organizations/{organization_id}", response_model=OrganizationRead)
def get_organization(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Organization:
    return get_membership(organization_id, user.id, db).organization


@router.get("/organizations/{organization_id}/sites", response_model=list[SiteRead])
def list_sites(organization_id: uuid.UUID, user: CurrentUser, db: DbSession) -> list[Site]:
    get_membership(organization_id, user.id, db)
    statement = select(Site).where(Site.organization_id == organization_id).order_by(Site.created_at, Site.id)
    return list(db.scalars(statement))


@router.post(
    "/organizations/{organization_id}/sites",
    response_model=SiteRead,
    status_code=status.HTTP_201_CREATED,
)
def create_site(
    organization_id: uuid.UUID, payload: SiteCreate, user: CurrentUser, db: DbSession
) -> Site:
    membership = get_membership(organization_id, user.id, db)
    if membership.role not in {MembershipRole.OWNER, MembershipRole.ADMIN}:
        raise HTTPException(403, "Insufficient organization permissions")

    site = Site(
        organization_id=organization_id,
        name=payload.name,
        canonical_domain=payload.domain.lower().rstrip("."),
    )
    db.add(site)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if isinstance(exc.orig, UniqueViolation) and exc.orig.diag.constraint_name == "uq_site_org_domain":
            raise HTTPException(409, "This domain is already registered for the organization") from None
        raise
    return site
