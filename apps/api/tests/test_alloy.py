"""Alloy integration tests. The SDK client is faked: these never touch the network."""
import json
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.integrations.alloy import AlloyIntegration, sidecar_metadata
from app.models import WorkspaceSettings
from app.store import store


def _make_device(client) -> str:
    did = client.post("/onboarding", data={"model_name": "SO-101", "name": "test-arm"}).json()["id"]
    client.post(f"/devices/{did}/syncs", json={"device_id": did, "signals": {"motor_temp": 85.0}})
    client.post(f"/devices/{did}/diagnose")
    return did


@dataclass
class _Session:
    path: str
    prefix: str


class FakeStore:
    calls: dict = {}
    reject = False

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def list_files(self, **kw):
        if FakeStore.reject:
            raise PermissionError("401 invalid api key")
        return []

    async def upload_folder(self, local, *, path, overwrite):
        files = sorted(p.name for p in Path(local).iterdir())
        FakeStore.calls.update(files=files, path=path, overwrite=overwrite)
        prefix = f"uploads/sdk-uploads/{path}/"
        return SimpleNamespace(session=_Session(path, prefix),
                               files=[SimpleNamespace(key=prefix + n) for n in files], total_bytes=123)


@pytest.fixture
def fake_alloy(monkeypatch):
    FakeStore.calls, FakeStore.reject = {}, False

    def connect(self, key):
        FakeStore.calls["key"] = key
        return FakeStore()

    monkeypatch.setattr(AlloyIntegration, "_connect", connect)
    return FakeStore


def test_bundle_contents(client, tmp_path: Path):
    did = _make_device(client)
    art_json = client.get(f"/devices/{did}/artifact").json()
    from app.models import TwinArtifact

    art = TwinArtifact.model_validate(art_json)
    files = AlloyIntegration().write_bundle(art, tmp_path)
    assert sorted(p.name for p in files) == ["metadata.json", "twin_artifact.json"]

    meta = json.loads((tmp_path / "metadata.json").read_text())
    assert all(isinstance(v, (str, int, float)) for v in meta.values())  # Alloy sidecars: flat scalars
    assert meta == sidecar_metadata(art)
    assert meta["device_id"] == did and meta["robot_model"] == "SO-101"
    assert json.loads((tmp_path / "twin_artifact.json").read_text())["failure_map"]["roots"]


def test_settings_key_is_verified_masked_and_used_for_push(client, fake_alloy):
    r = client.put("/settings", json={"alloy_api_key": "ak_WORKSPACEKEY1234"})
    assert r.status_code == 200, r.text
    assert r.json()["alloy_api_key"] == "ak_…1234"
    assert "WORKSPACEKEY" not in client.get("/settings").text

    did = _make_device(client)
    r = client.post(f"/devices/{did}/integrations/alloy/push")
    assert r.status_code == 200, r.text
    receipt = r.json()
    assert fake_alloy.calls["key"] == "ak_WORKSPACEKEY1234"
    assert fake_alloy.calls["overwrite"] is False
    assert fake_alloy.calls["files"] == ["metadata.json", "twin_artifact.json"]
    assert fake_alloy.calls["path"].startswith(f"alloyed-forces/{did}/v1-")
    assert client.get(f"/devices/{did}/integrations/pushes").json()[0] == receipt


def test_bad_key_rejected(client, fake_alloy):
    fake_alloy.reject = True
    r = client.put("/settings", json={"alloy_api_key": "ak_bad_key_000000"})
    assert r.status_code == 400 and "rejected" in r.text
    assert client.get("/settings").json()["alloy_api_key"] is None


def test_clear_key(client, fake_alloy):
    client.put("/settings", json={"alloy_api_key": "ak_WORKSPACEKEY1234"})
    assert client.put("/settings", json={"alloy_api_key": ""}).json()["alloy_api_key"] is None


def test_host_key_not_shared_by_default(client, monkeypatch, fake_alloy):
    monkeypatch.setenv("ALLOY_API_KEY", "ak_HOSTKEY_SECRET")
    did = _make_device(client)
    assert {i["name"]: i["configured"] for i in client.get("/integrations").json()}["alloy"] is False
    assert client.post(f"/devices/{did}/integrations/alloy/push").status_code == 400

    monkeypatch.setenv("ALLOW_SHARED_ALLOY_KEY", "true")
    assert client.post(f"/devices/{did}/integrations/alloy/push").status_code == 200
    assert fake_alloy.calls["key"] == "ak_HOSTKEY_SECRET"


def test_store_roundtrip_settings():
    store.put_settings("ws-roundtrip-0000000", WorkspaceSettings(alloy_api_key="ak_x"))
    assert store.get_settings("ws-roundtrip-0000000").alloy_api_key == "ak_x"
    assert store.get_settings("ws-other-000000000").alloy_api_key is None
