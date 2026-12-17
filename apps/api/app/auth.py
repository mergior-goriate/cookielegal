from hashlib import sha256
from typing import Annotated

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg.errors import UniqueViolation
from redis.exceptions import RedisError
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth_limits import limit_auth
from app.cache import redis_client
from app.config import settings
from app.db import get_db
from app.models import Membership, MembershipRole, Organization, User
from app.schemas import (
    LoginRequest,
    PasswordUpdate,
    ProfileUpdate,
    RegisterRequest,
    TokenResponse,
    UserRead,
)
from app.security import (
    ACCESS_TOKEN_MINUTES,
    create_access_token,
    decode_access_claims,
    hash_password,
    verify_password,
)

router = APIRouter(prefix=f"{settings.api_prefix}/auth", tags=["authentication"])
bearer = HTTPBearer(auto_error=False)
DbSession = Annotated[Session, Depends(get_db)]
BearerCredentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]

# Perform the same Argon2 work when the account has no usable stored hash.
_dummy_hash = hash_password("cookielegal-authentication-timing-placeholder")


def revocation_key(token: str) -> str:
    return f"auth:revoked:{sha256(token.encode()).hexdigest()}"


def get_current_user(
    credentials: BearerCredentials,
    db: DbSession,
) -> User:
    unauthorized = HTTPException(401, "Invalid or missing access token", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        user_id, version = decode_access_claims(credentials.credentials)
    except (jwt.PyJWTError, ValueError, TypeError):
        raise unauthorized from None
    try:
        revoked = redis_client.exists(revocation_key(credentials.credentials))
    except RedisError:
        raise HTTPException(503, "Authentication temporarily unavailable") from None
    if revoked:
        raise unauthorized
    user = db.scalar(select(User).where(User.id == user_id, User.is_active.is_(True), User.session_version == version))
    if user is None:
        raise unauthorized
    return user


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, response: Response, db: DbSession) -> TokenResponse:
    email = payload.email
    limit_auth(request, "register", email)
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists")

    user = User(email=email, password_hash=hash_password(payload.password))
    organization_name = payload.organization_name or f"{email.rsplit('@', 1)[0][:148]}'s workspace"
    organization = Organization(name=organization_name)
    db.add_all([user, organization])
    try:
        db.flush()
        db.add(
            Membership(organization_id=organization.id, user_id=user.id, role=MembershipRole.OWNER)
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if isinstance(exc.orig, UniqueViolation) and exc.orig.diag.constraint_name == "ix_users_email":
            raise HTTPException(409, "An account with this email already exists") from None
        raise
    response.headers["Cache-Control"] = "no-store"
    return TokenResponse(access_token=create_access_token(user.id, user.session_version), user=UserRead.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: DbSession) -> TokenResponse:
    email = payload.email
    limit_auth(request, "login", email)
    user = db.scalar(select(User).where(User.email == email))
    password_hash = user.password_hash if user is not None else None
    verified = verify_password(payload.password, password_hash or _dummy_hash)
    if user is None or not user.is_active or not password_hash or not verified:
        raise HTTPException(401, "Invalid email or password")
    response.headers["Cache-Control"] = "no-store"
    return TokenResponse(access_token=create_access_token(user.id, user.session_version), user=UserRead.model_validate(user))


CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get("/me", response_model=UserRead)
def get_me(current_user: CurrentUser, response: Response) -> User:
    response.headers["Cache-Control"] = "no-store"
    return current_user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(_user: CurrentUser, credentials: BearerCredentials) -> Response:
    assert credentials is not None
    try:
        redis_client.set(revocation_key(credentials.credentials), "1", ex=ACCESS_TOKEN_MINUTES * 60)
    except RedisError:
        raise HTTPException(503, "Authentication temporarily unavailable") from None
    return Response(status_code=status.HTTP_204_NO_CONTENT, headers={"Cache-Control": "no-store"})


@router.patch("/me", response_model=UserRead)
def update_me(payload: ProfileUpdate, user: CurrentUser, db: DbSession, response: Response) -> User:
    user.display_name = payload.display_name
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return user


@router.post("/password", status_code=204)
def update_password(payload: PasswordUpdate, request: Request, user: CurrentUser, db: DbSession) -> Response:
    limit_auth(request, "password-change", user.email)
    # Refresh the already loaded object under the row lock before comparing credentials.
    locked = db.scalar(
        select(User).where(
            User.id == user.id, User.is_active.is_(True), User.session_version == user.session_version,
        )
        .execution_options(populate_existing=True).with_for_update()
    )
    if locked is None or not locked.password_hash or not verify_password(payload.current_password, locked.password_hash):
        raise HTTPException(401, "Invalid current password")
    if payload.new_password == payload.current_password:
        raise HTTPException(422, "Choose a different password")
    locked.password_hash = hash_password(payload.new_password)
    locked.session_version += 1
    db.commit()
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
