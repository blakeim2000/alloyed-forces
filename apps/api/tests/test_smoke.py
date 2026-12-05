from fastapi.testclient import TestClient

from app.main import app
from conftest import new_client


def test_end_to_end_skeleton(client):
    r = client.post("/onboarding", data={"model_name": "Demo Arm v1"},
                    files=[("photos", ("a.jpg", b"fake", "image/jpeg"))])
    assert r.status_code == 200, r.text
    dev = r.json()
    did = dev["id"]
    assert dev["components"]

    assert client.get("/devices").json()
    assert client.get(f"/devices/{did}/failure-map").json()["roots"]

    client.post(f"/devices/{did}/syncs", json={"device_id": did, "signals": {"motor_temp": 81.0}})
    assert len(client.get(f"/devices/{did}/syncs").json()) == 1
    diag = client.post(f"/devices/{did}/diagnose").json()
    assert diag["suspects"][0]["probability"] > 0

    diag = client.post(f"/devices/{did}/problems", json={"description": "shoulder overheating"}).json()
    assert diag["trigger"] == "user_report"

    assert client.get("/dashboard/top-problems").json()
    rep = client.get("/reports/fleet").json()
    assert rep["device_count"] == 1 and rep["diagnosis_count"] == 2
    assert client.get(f"/devices/{did}/artifact").json()["schema_version"]
    assert {i["name"] for i in client.get("/integrations").json()} == {"alloy", "antioch"}


def test_workspace_required():
    anon = TestClient(app)
    assert anon.get("/health").status_code == 200
    assert anon.get("/devices").status_code == 401
    anon.headers["X-Workspace-Id"] = "short"
    assert anon.get("/devices").status_code == 401


def test_workspaces_are_isolated():
    a, b = new_client(), new_client()
    did = a.post("/onboarding", data={"model_name": "A-bot"}).json()["id"]
    assert [d["id"] for d in a.get("/devices").json()] == [did]
    assert b.get("/devices").json() == []
    assert b.get(f"/devices/{did}").status_code == 404
    assert b.post(f"/devices/{did}/diagnose").status_code == 404
    # ?ws= works for plain links (e.g. "view artifact JSON")
    ws = a.headers["X-Workspace-Id"]
    assert TestClient(app).get(f"/devices/{did}/artifact?ws={ws}").status_code == 200


def test_too_many_photos(client):
    files = [("photos", (f"{i}.jpg", b"x", "image/jpeg")) for i in range(13)]
    assert client.post("/onboarding", data={"model_name": "X"}, files=files).status_code == 413
