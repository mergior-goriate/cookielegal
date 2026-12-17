import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.schemas import SiteCreate

client = TestClient(app)


def test_health_endpoint_reports_service() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"
    assert response.json()["service"] == "cookielegal-api"


def test_resource_routes_are_disabled_in_production(monkeypatch) -> None:
    from app import routes

    monkeypatch.setattr(routes.settings, "app_env", "production")
    response = client.post("/api/v1/organizations", json={"name": "Test Org"})
    assert response.status_code == 503


def test_site_domain_length_and_labels_are_validated() -> None:
    assert SiteCreate(name="Example site", domain="example.com").domain == "example.com"
    with pytest.raises(ValidationError):
        SiteCreate(name="Example site", domain="-invalid.example.com")
