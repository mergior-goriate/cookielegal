import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, BeforeValidator, ConfigDict, EmailStr, Field, StringConstraints

DOMAIN_PATTERN = (
    r"^"
    r"(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+"
    r"[a-zA-Z]{2,63}$"
)


def normalize_email(value: object) -> object:
    return value.strip().lower() if isinstance(value, str) else value


AccountEmail = Annotated[EmailStr, BeforeValidator(normalize_email), Field(max_length=320)]
ResourceName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=160)]


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: AccountEmail
    password: str = Field(min_length=12, max_length=128)
    organization_name: ResourceName | None = None


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: AccountEmail
    password: str = Field(min_length=1, max_length=128)


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    display_name: ResourceName | None


class PasswordUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    display_name: str | None
    email_verified_at: datetime | None
    created_at: datetime


class TokenResponse(BaseModel):
    token_type: str = "bearer"
    access_token: str
    expires_in: int = 1800
    user: UserRead


class OrganizationCreate(BaseModel):
    name: ResourceName


class OrganizationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    plan_code: str
    created_at: datetime


class SiteCreate(BaseModel):
    name: ResourceName
    domain: str = Field(min_length=3, max_length=253, pattern=DOMAIN_PATTERN)


class SiteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    organization_id: uuid.UUID
    name: str
    canonical_domain: str
    is_verified: bool
    created_at: datetime
