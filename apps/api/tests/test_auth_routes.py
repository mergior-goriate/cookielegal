from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_profile_requires_bearer_token() -> None:
    response = client.get("/api/v1/auth/me")
    assert response.status_code == 401


def test_registration_schema_rejects_short_password() -> None:
    response = client.post(
        "/api/v1/auth/register",
        json={"email": "person@example.com", "password": "short"},
    )
    assert response.status_code == 422
    assert all("input" not in issue for issue in response.json()["detail"])
