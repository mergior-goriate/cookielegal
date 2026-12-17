import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.config import settings
from app.db import SessionLocal
from app.main import app
from app.models import Membership, MembershipRole, Organization, User

pytestmark = pytest.mark.skipif(
    os.environ.get("COOKIELEGAL_INTEGRATION_TESTS") != "1",
    reason="Set COOKIELEGAL_INTEGRATION_TESTS=1 with migrated test PostgreSQL and dedicated Redis",
)
client = TestClient(app, client=("192.0.2.20", 50000))
password = "strong-integration-test-password"


@pytest.fixture
def accounts():
    emails = []

    def make_application() -> dict[str, str]:
        email = f"cookielegal-test-{uuid4().hex}@example.com"
        emails.append(email)
        return {"email": email, "password": password}

    yield make_application

    with SessionLocal.begin() as db:
        users = select(User.id).where(User.email.in_(emails))
        organizations = list(
            db.scalars(select(Membership.organization_id).where(Membership.user_id.in_(users)))
        )
        db.execute(delete(User).where(User.email.in_(emails)))
        db.execute(delete(Organization).where(Organization.id.in_(organizations)))


def register(payload: dict[str, str]):
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201, response.json()
    assert response.headers["cache-control"] == "no-store"
    return response.json()


def bearer(data: dict) -> dict[str, str]:
    return {"Authorization": f"Bearer {data['access_token']}"}


def test_registration_login_expiration_and_deactivation(accounts) -> None:
    payload = accounts()
    data = register({**payload, "email": f"  {payload['email'].upper()}  "})
    assert data["user"]["email"] == payload["email"]
    assert "password_hash" not in data["user"]
    assert client.post("/api/v1/auth/register", json=payload).status_code == 409
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == payload["email"]))
        assert user is not None and user.password_hash.startswith("$argon2id$")
        assert len(user.memberships) == 1
        membership = user.memberships[0]
        assert membership.role == MembershipRole.OWNER
        assert membership.organization.plan_code == "free"

    login = client.post("/api/v1/auth/login", json=payload)
    assert login.status_code == 200
    assert client.get("/api/v1/auth/me", headers=bearer(login.json())).json() == data["user"]
    wrong = client.post("/api/v1/auth/login", json={**payload, "password": "wrong"})
    assert wrong.status_code == 401
    now = datetime.now(UTC)
    expired = jwt.encode(
        {"sub": data["user"]["id"], "type": "access", "iat": now - timedelta(minutes=40),
         "exp": now - timedelta(minutes=10)},
        settings.secret_key,
        algorithm="HS256",
    )
    for token in (expired, "invalid"):
        assert client.get("/api/v1/auth/me", headers=bearer({"access_token": token})).status_code == 401

    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.email == payload["email"]))
        assert user is not None
        user.is_active = False
    assert client.post("/api/v1/auth/login", json=payload).status_code == 401
    assert client.get("/api/v1/auth/me", headers=bearer(data)).status_code == 401


def test_registration_race_creates_one_owner(accounts) -> None:
    payload = accounts()
    with ThreadPoolExecutor(max_workers=2) as pool:
        responses = pool.map(lambda _: client.post("/api/v1/auth/register", json=payload), range(2))
        assert sorted(response.status_code for response in responses) == [201, 409]
    with SessionLocal() as db:
        users = db.scalars(select(User).where(User.email == payload["email"])).all()
        assert len(users) == 1
        assert [membership.role for membership in users[0].memberships] == [MembershipRole.OWNER]


def test_membership_gates_resource_access(accounts) -> None:
    owner = register(accounts())
    outsider = register(accounts())
    owner_headers, outsider_headers = bearer(owner), bearer(outsider)
    organizations = client.get("/api/v1/organizations", headers=owner_headers).json()
    assert len(organizations) == 1
    org = f"/api/v1/organizations/{organizations[0]['id']}"
    site = {"name": "Example", "domain": "example.com"}
    assert client.get(org, headers=outsider_headers).status_code == 404
    assert client.get(f"{org}/sites", headers=outsider_headers).status_code == 404
    assert client.post(f"{org}/sites", json=site, headers=outsider_headers).status_code == 404
    assert client.post(f"{org}/sites", json=site, headers=owner_headers).status_code == 201
    assert client.post(f"{org}/sites", json=site, headers=owner_headers).status_code == 409
    with SessionLocal.begin() as db:
        member = db.scalar(select(User).where(User.email == owner["user"]["email"]))
        assert member is not None
        member.memberships[0].role = MembershipRole.ANALYST
    assert len(client.get(f"{org}/sites", headers=owner_headers).json()) == 1
    assert client.post(f"{org}/sites", json=site, headers=owner_headers).status_code == 403


def test_ready_and_rate_limit(accounts) -> None:
    assert client.get("/ready").json() == {"status": "ready", "database": "ok", "redis": "ok"}
    payload = accounts()
    for _ in range(15):
        assert client.post("/api/v1/auth/login", json=payload).status_code == 401
    response = client.post("/api/v1/auth/login", json=payload)
    assert response.status_code == 429
    assert response.headers["retry-after"] == "60"


def test_logout_revokes_only_the_current_token(accounts) -> None:
    payload = accounts()
    first = register(payload)
    second = client.post("/api/v1/auth/login", json=payload).json()
    assert first["access_token"] != second["access_token"]
    assert client.post("/api/v1/auth/logout", headers=bearer(first)).status_code == 204
    assert client.get("/api/v1/auth/me", headers=bearer(first)).status_code == 401
    assert client.get("/api/v1/auth/me", headers=bearer(second)).status_code == 200
