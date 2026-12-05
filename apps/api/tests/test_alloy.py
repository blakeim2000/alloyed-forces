"""Alloy integration tests. The SDK client is faked: these never touch the network."""
import json
import sys
import types
from dataclasses import dataclass
from pathlib import Path

from fastapi.testclient import TestClient

from app.integrations.alloy import AlloyIntegration, sidecar_metadata
from app.main import app

client = TestClient(app)


def _make_device() -> str:
    r = client.post("/onboarding", data={"model_name": "SO-101", "name": "test-arm"})
    did = r.json()["id"]
    client.post(f"/devices/{did}/syncs", json={"device_id": did, "signals": {"motor_temp": 85.0}})
    client.post(f"/devices/{did}/diagnose")
    return did


def test_bundle_contents(tmp_path: Path):
    did = _make_device()
    from app.routers.integrations import artifact

    art = artifact(did)
    files = AlloyIntegration().write_bundle(art, tmp_path)
    assert sorted(p.name for p in files) == ["metadata.json", "twin_artifact.json"]

    meta = json.loads((tmp_path / "metadata.json").read_text())
    # Alloy sidecars must be flat scalars with stable types
    assert all(isinstance(v, (str, int, float)) for v in meta.values())
    assert meta == sidecar_metadata(art)
    assert meta["device_id"] == did and meta["robot_model"] == "SO-101"

    full = json.loads((tmp_path / "twin_artifact.json").read_text())
    assert full["device"]["id"] == did and full["failure_map"]["roots"]


def test_storage_path_is_versioned():
    did = _make_device()
    from app.routers.integrations import artifact

    p = AlloyIntegration().storage_path(artifact(did))
    assert p.startswith(f"alloyed-forces/{did}/v1-") and not p.endswith("/")


def test_push_uses_sdk_and_records_receipt(monkeypatch):
    calls = {}

    @dataclass
    class Session:
        path: str
        prefix: str

    @dataclass
    class F:
        key: str

    class FakeStore:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def upload_folder(self, local, *, path, overwrite):
            calls["files"] = sorted(p.name for p in Path(local).iterdir())
            calls["path"], calls["overwrite"] = path, overwrite
            prefix = f"uploads/sdk-uploads/{path}/"
            return types.SimpleNamespace(session=Session(path, prefix),
                                         files=[F(prefix + n) for n in calls["files"]], total_bytes=123)

    def async_connect(**kw):
        calls["connect"] = kw
        return FakeStore()

    fake = types.ModuleType("alloy")
    fake.storage = types.SimpleNamespace(async_connect=async_connect)
    monkeypatch.setitem(sys.modules, "alloy", fake)
    monkeypatch.setenv("ALLOY_API_KEY", "ak_test")

    did = _make_device()
    r = client.post(f"/devices/{did}/integrations/alloy/push")
    assert r.status_code == 200, r.text
    receipt = r.json()
    assert calls["connect"]["api_key"] == "ak_test"
    assert calls["overwrite"] is False
    assert calls["files"] == ["metadata.json", "twin_artifact.json"]
    assert receipt["prefix"] == f"uploads/sdk-uploads/{calls['path']}/"
    assert client.get(f"/devices/{did}/integrations/pushes").json()[0] == receipt


def test_push_not_configured(monkeypatch):
    monkeypatch.delenv("ALLOY_API_KEY", raising=False)
    did = _make_device()
    assert client.post(f"/devices/{did}/integrations/alloy/push").status_code == 400
