from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_end_to_end_skeleton():
    r = client.post("/onboarding", data={"model_name": "Demo Arm v1"},
                    files=[("photos", ("a.jpg", b"fake", "image/jpeg"))])
    assert r.status_code == 200, r.text
    dev = r.json()
    did = dev["id"]
    assert dev["components"]

    assert client.get("/devices").json()
    assert client.get(f"/devices/{did}/failure-map").json()["roots"]

    client.post(f"/devices/{did}/syncs", json={"device_id": did, "signals": {"motor_temp": 81.0}})
    diag = client.post(f"/devices/{did}/diagnose").json()
    assert diag["suspects"][0]["probability"] > 0

    diag = client.post(f"/devices/{did}/problems", json={"description": "shoulder overheating"}).json()
    assert diag["trigger"] == "user_report"

    assert client.get("/dashboard/top-problems").json()
    assert client.get("/reports/fleet").json()["device_count"] >= 1
    assert client.get(f"/devices/{did}/artifact").json()["schema_version"]
    assert {i["name"] for i in client.get("/integrations").json()} == {"alloy", "antioch"}
