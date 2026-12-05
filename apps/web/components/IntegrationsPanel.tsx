"use client";
/**
 * WORKSTREAM: alloy-integration / antioch-integration
 * Push this device's TwinArtifact to each configured platform, plus push history.
 */
import { useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export function IntegrationsPanel({ deviceId }: { deviceId: string }) {
  const { data: integrations } = useApi(api.integrations);
  const { data: pushes, reload } = useApi(() => api.pushes(deviceId), [deviceId]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function push(name: string) {
    setBusy(name); setErr(null);
    try { await api.pushArtifact(deviceId, name); reload(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(null); }
  }

  return (
    <div className="panel">
      <h3>Integrations</h3>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {integrations?.map((i) => (
          <button key={i.name} onClick={() => push(i.name)} disabled={!i.configured || busy !== null}
            title={i.configured ? "" : "Add an API key in Settings"}>
            {busy === i.name ? `Pushing to ${i.name}…` : `Push artifact to ${i.name}`}
          </button>
        ))}
        <a href={api.artifactUrl(deviceId)} target="_blank" rel="noreferrer" style={{ alignSelf: "center" }}>View artifact JSON</a>
      </div>
      {integrations?.some((i) => !i.configured) && (
        <p className="muted">Add API keys in <a href="/settings">Settings</a> to enable pushes.</p>
      )}
      {err && <p className="muted">Error: {err}</p>}
      {pushes && pushes.length > 0 && (
        <table style={{ marginTop: 12 }}>
          <thead><tr><th>Platform</th><th>Pushed</th><th>Location</th></tr></thead>
          <tbody>
            {pushes.map((p) => (
              <tr key={p.prefix}>
                <td>{p.integration}</td>
                <td className="muted">{new Date(p.pushed_at).toLocaleString()}</td>
                <td>
                  <code>{p.prefix}</code>
                  {p.app_url && <> · <a href={p.app_url} target="_blank" rel="noreferrer">open Alloy</a></>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
