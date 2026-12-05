"""Workspace settings: per-workspace integration API keys (never returned unmasked)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from ..integrations.registry import INTEGRATIONS
from ..models import mask_key
from ..store import store
from ..workspace import workspace

router = APIRouter(prefix="/settings", tags=["settings"])


class SettingsView(BaseModel):
    workspace_id: str
    alloy_api_key: str | None      # masked
    antioch_api_key: str | None    # masked


class KeyUpdate(BaseModel):
    # "" clears the key; null leaves it unchanged
    alloy_api_key: str | None = Field(default=None, max_length=256)
    antioch_api_key: str | None = Field(default=None, max_length=256)


def _view(ws: str) -> SettingsView:
    s = store.get_settings(ws)
    return SettingsView(workspace_id=ws, alloy_api_key=mask_key(s.alloy_api_key),
                        antioch_api_key=mask_key(s.antioch_api_key))


@router.get("", response_model=SettingsView)
def read(ws: str = Depends(workspace)) -> SettingsView:
    return _view(ws)


@router.put("", response_model=SettingsView)
async def update(body: KeyUpdate, ws: str = Depends(workspace)) -> SettingsView:
    s = store.get_settings(ws)
    for field, integ_name in (("alloy_api_key", "alloy"), ("antioch_api_key", "antioch")):
        new = getattr(body, field)
        if new is None:
            continue
        new = new.strip()
        if new:
            try:
                await INTEGRATIONS[integ_name].verify(new)
            except Exception as e:
                raise HTTPException(400, f"{integ_name} rejected this key: {type(e).__name__}: {e}")
        setattr(s, field, new or None)
    store.put_settings(ws, s)
    return _view(ws)
