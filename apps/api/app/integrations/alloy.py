"""Alloy integration: push a device's TwinArtifact into Alloy Storage.

WORKSTREAM: alloy-integration

How it works (alloy-sdk, Storage API — the MCP server is for agents, not this app):
  - Auth: each workspace saves its own Alloy key on the Settings page
    (Alloy app -> Storage -> Data -> API keys). The server's ALLOY_API_KEY is used
    as a fallback only when ALLOW_SHARED_ALLOY_KEY=true, so visitors can't push
    into the host's Alloy org by default.
  - Each push writes one folder to Storage at
        uploads/sdk-uploads/alloyed-forces/<device_id>/<version>/
    containing
        twin_artifact.json  - the full TwinArtifact (device, failure map, diagnosis)
        metadata.json       - flat sidecar; Alloy exposes keys as `sidecar.<key>`
                              filters on any MCAP in this folder or below.
  - SDK uploads are append-only (overwrite=True raises, no delete), so every push
    gets a fresh, timestamped version folder. Remove old ones in the Alloy app.

Constraints learned the hard way (see alloy-hackathon/scripts/alloy_ingest/README.md):
  - alloy-sdk needs Python 3.12 exactly.
  - Only .mcap / .json / .yml / .yaml are accepted; one bad file fails the batch.
  - Only MCAP files are ingested into SQL tables / become missions. JSON is stored as-is.

TODO (next steps):
  - Write syncs as recording.mcap so each push becomes an Alloy mission the Alloy
    agent can analyse. Type every schema leaf and never change a field's type.
  - pull_syncs: query alloy.mesh.* via `alloy.sql` to bring Alloy telemetry back.
"""
from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from ..models import TwinArtifact, WorkspaceSettings
from .base import Integration

DEFAULT_DATA_URL = "https://data.usealloy.ai"
DEFAULT_APP_URL = "https://aus.usealloy.ai"
ROOT_PATH = "alloyed-forces"


def sidecar_metadata(artifact: TwinArtifact) -> dict[str, str | int | float]:
    """Flat key/values Alloy turns into `sidecar.<key>` filters. Keep types stable."""
    d, fm, diag = artifact.device, artifact.failure_map, artifact.latest_diagnosis
    top = diag.suspects[0] if diag and diag.suspects else None
    return {
        "source": "alloyed-forces",
        "schema_version": artifact.schema_version,
        "device_id": d.id,
        "device_name": d.name,
        "robot_model": d.model_name,
        "component_count": len(d.components),
        "failure_map_version": fm.version,
        "failure_mode_count": sum(len(r.children) or 1 for r in fm.roots),
        "top_suspect": top.title if top else "",
        "top_suspect_component": (top.component_id or "") if top else "",
        "top_suspect_probability": round(top.probability, 3) if top else 0.0,
    }


class AlloyIntegration(Integration):
    name = "alloy"

    def api_key(self, settings: WorkspaceSettings) -> str | None:
        if settings.alloy_api_key:
            return settings.alloy_api_key
        if os.getenv("ALLOW_SHARED_ALLOY_KEY", "").lower() in ("1", "true", "yes"):
            return os.getenv("ALLOY_API_KEY") or None
        return None

    @staticmethod
    def _storage():
        try:
            from alloy import storage
        except ImportError as e:  # most often: venv is not Python 3.12
            raise RuntimeError("alloy-sdk is not installed (it requires Python 3.12)") from e
        return storage

    def _connect(self, key: str):
        return self._storage().async_connect(
            api_key=key, base_url=os.getenv("ALLOY_DATA_URL", DEFAULT_DATA_URL))

    async def verify(self, key: str) -> None:
        """Cheap authenticated call so bad keys fail at save time, not at push time."""
        async with self._connect(key) as store:
            await store.list_files(path=ROOT_PATH, max_keys=1)

    def storage_path(self, artifact: TwinArtifact, now: datetime | None = None) -> str:
        now = now or datetime.now(timezone.utc)
        version = f"v{artifact.failure_map.version}-{now:%Y%m%dT%H%M%SZ}"
        return f"{ROOT_PATH}/{artifact.device.id}/{version}"

    def write_bundle(self, artifact: TwinArtifact, folder: Path) -> list[Path]:
        files = {
            "twin_artifact.json": artifact.model_dump(mode="json"),
            "metadata.json": sidecar_metadata(artifact),
        }
        out = []
        for name, data in files.items():
            p = folder / name
            p.write_text(json.dumps(data, indent=2), encoding="utf-8")
            out.append(p)
        return out

    async def push_artifact(self, artifact: TwinArtifact, settings: WorkspaceSettings) -> dict:
        key = self.api_key(settings)
        if not key:
            raise RuntimeError("no Alloy API key for this workspace")
        path = self.storage_path(artifact)
        with tempfile.TemporaryDirectory(prefix="alloy-push-") as tmp:
            self.write_bundle(artifact, Path(tmp))
            async with self._connect(key) as store:
                result = await store.upload_folder(tmp, path=path, overwrite=False)

        return {
            "integration": self.name,
            "path": result.session.path,
            "prefix": result.session.prefix,
            "files": [f.key for f in result.files],
            "bytes": result.total_bytes,
            "pushed_at": datetime.now(timezone.utc).isoformat(),
            "app_url": os.getenv("ALLOY_APP_URL", DEFAULT_APP_URL),
        }
