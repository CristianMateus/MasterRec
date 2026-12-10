import pytest
from fastapi.testclient import TestClient

from potaje.api import create_app
from potaje.models import POTAJE


ORIGIN = "http://127.0.0.1:8765"


@pytest.fixture()
def client(tmp_path):
    with TestClient(create_app(tmp_path, tmp_path / "ui"), base_url=ORIGIN) as app:
        yield app


def test_local_api_access_protection(client):
    assert client.get("/api/session", headers={"Host": "localhost:8765"}).status_code == 403
    assert client.get("/api/session", headers={"Origin": "https://elsewhere.invalid"}).status_code == 403
    assert client.get("/api/session", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 403
    session = client.get("/api/session")
    assert session.json()["profile"] == POTAJE
    assert "frame-ancestors 'none'" in session.headers["Content-Security-Policy"]
    assert "access-control-allow-origin" not in session.headers
    assert client.post("/api/profiles", json={"name": "Bad origin"}).status_code == 403
    token = session.json()["token"]
    assert (
        client.post(
            "/api/profiles",
            json={"name": "Bad token"},
            headers={"Origin": ORIGIN, "X-Potaje-Token": "wrong"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/profiles", json={"name": "Missing origin"}, headers={"X-Potaje-Token": token}
        ).status_code
        == 403
    )


def test_profile_validation_and_local_paths(client):
    headers = {"Origin": ORIGIN, "X-Potaje-Token": client.get("/api/session").json()["token"]}
    assert client.post("/api/profiles", json={"name": "A" * 26000}, headers=headers).status_code == 413
    invalid = client.post(
        "/api/profiles", json={"name": "Clipper", "data": "private path"}, headers=headers
    )
    assert invalid.status_code == 422
    assert "private path" not in invalid.text
    saved = client.post("/api/profiles", json={"name": "Custom"}, headers=headers)
    assert saved.status_code == 200
    assert any(item["id"] == saved.json()["id"] for item in client.get("/api/profiles").json())
    assert client.get("/api/media/" + "a" * 32).status_code == 400
    assert client.get("/api/media/%2E%2E%2Fpotaje.sqlite3").status_code == 404
    alien = client.post(
        "/api/import", content=b"invalid", headers={**headers, "X-Potaje-Filename": "..%2fprivate%2emp4"}
    )
    assert alien.status_code == 400
