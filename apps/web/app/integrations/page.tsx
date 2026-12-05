"use client";
/**
 * WORKSTREAM: alloy-integration / antioch-integration
 * Every integration consumes the same TwinArtifact (GET /devices/{id}/artifact).
 * TODO: per-device push buttons, connection setup flow, sync status, last pushed version.
 */
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function Integrations() {
  const { data, error } = useApi(api.integrations);
  return (
    <>
      <h1>Integrations</h1>
      {error && <p className="muted">API unreachable: {error}</p>}
      {data?.map((i) => (
        <div key={i.name} className="panel">
          <strong style={{ textTransform: "capitalize" }}>{i.name}</strong>{" "}
          <span className="muted">{i.configured ? "configured" : "not configured"}</span>
        </div>
      ))}
      <p className="muted">Add or change API keys in <a href="/settings">Settings</a>. Push from a device page.</p>
      <Todo>connect flow, per-device push, push history</Todo>
    </>
  );
}
