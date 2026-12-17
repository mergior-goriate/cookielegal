import hmac
import secrets
import uuid
from hashlib import sha256

from dns.exception import DNSException
from dns.resolver import NXDOMAIN, NoAnswer, resolve
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from sqlalchemy import select

from app.auth import CurrentUser, DbSession
from app.auth_limits import limit_request
from app.config import settings
from app.models import MembershipRole, Site
from app.routes import get_membership
from app.schemas import SiteRead

router = APIRouter(prefix=settings.api_prefix, tags=["domain verification"])


class DomainChallenge(BaseModel):
    name: str
    value: str


def managed_site(organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession) -> Site:
    role = get_membership(organization_id, user.id, db).role
    if role not in {MembershipRole.OWNER, MembershipRole.ADMIN}:
        raise HTTPException(403, "Insufficient organization permissions")
    site = db.scalar(
        select(Site)
        .where(Site.id == site_id, Site.organization_id == organization_id)
        .with_for_update()
    )
    if site is None:
        raise HTTPException(404, "Website not found")
    return site


def read_challenges(name: str) -> list[str]:
    try:
        records = resolve(name, "TXT", lifetime=3, search=False)
        return [b"".join(record.strings).decode("ascii", errors="replace") for record in records]
    except (NXDOMAIN, NoAnswer):
        return []
    except DNSException:
        raise HTTPException(503, "Domain verification temporarily unavailable") from None


def challenge_name(site: Site) -> str:
    return f"_cookielegal.{site.canonical_domain}"


@router.post("/organizations/{organization_id}/sites/{site_id}/domain-challenge")
def issue_challenge(
    organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> DomainChallenge:
    site = managed_site(organization_id, site_id, user, db)
    if site.is_verified:
        raise HTTPException(409, "The website is already verified")
    if len(challenge_name(site)) > 253:
        raise HTTPException(422, "The domain name is too long for a DNS challenge")
    value = f"cookielegal-verification={secrets.token_urlsafe(32)}"
    site.verification_token_hash = sha256(value.encode()).hexdigest()
    db.commit()
    return DomainChallenge(name=challenge_name(site), value=value)


@router.post("/organizations/{organization_id}/sites/{site_id}/verify", response_model=SiteRead)
def verify_domain(
    organization_id: uuid.UUID, site_id: uuid.UUID, user: CurrentUser, db: DbSession
) -> Site:
    site = managed_site(organization_id, site_id, user, db)
    if site.is_verified:
        return site
    expected = site.verification_token_hash
    if not expected:
        raise HTTPException(409, "Request a domain challenge first")
    limit_request("domain:verification", str(site.id), 12)
    if not any(hmac.compare_digest(expected, sha256(value.encode()).hexdigest())
               for value in read_challenges(challenge_name(site))):
        raise HTTPException(409, "The DNS TXT record could not be verified")
    site.is_verified = True
    site.verification_token_hash = None
    db.commit()
    return site
