"""Hacky multi-tenancy: a workspace is an unguessable ID, no accounts.

The browser creates a random ID on first visit and sends it as `X-Workspace-Id`
(or `?ws=` for plain links). Anyone holding the ID has full access to that
workspace, which is the whole security model. Swap for real auth later
(Clerk / Auth.js / Supabase): only this dependency needs to change.
"""
import re

from fastapi import Header, HTTPException, Query

_VALID = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def workspace(
    x_workspace_id: str | None = Header(default=None),
    ws: str | None = Query(default=None, include_in_schema=False),
) -> str:
    wid = x_workspace_id or ws
    if not wid or not _VALID.match(wid):
        raise HTTPException(401, "missing or invalid workspace id (X-Workspace-Id header)")
    return wid
