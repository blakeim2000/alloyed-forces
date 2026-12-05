"""Alloy integration (via MCP).

WORKSTREAM: alloy-integration
Config: ALLOY_API_KEY, ALLOY_MCP_URL (see .env.example — never commit keys).
TODO:
  - Connect to Alloy's MCP server, list tools, map TwinArtifact -> Alloy objects.
  - Idempotent upsert keyed by device.id.
  - pull_syncs: subscribe/poll Alloy for telemetry.
"""
import os

from ..models import TwinArtifact
from .base import Integration


class AlloyIntegration(Integration):
    name = "alloy"

    def is_configured(self) -> bool:
        return bool(os.getenv("ALLOY_API_KEY"))

    async def push_artifact(self, artifact: TwinArtifact) -> dict:
        raise NotImplementedError("Alloy MCP push not implemented yet")
