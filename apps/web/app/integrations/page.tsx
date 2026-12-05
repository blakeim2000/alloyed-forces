"use client";
/**
 * WORKSTREAM: alloy-integration / antioch-integration
 * Every integration consumes the same TwinArtifact (GET /devices/{id}/artifact).
 * Push per device from here or from the device page (components/IntegrationsPanel.tsx).
 * TODO: connect flow, bulk push, push status from the platform (ingested / failed).
 */
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Device, PushReceipt } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function DeviceRow({ device, configured }: { device: Device; configured: string[] }) {
  const { data: pushes, reload } = useApi(() => api.pushes(device.id), [device.id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const last: PushReceipt | undefined = pushes?.[0];

  async function push(name: string) {
    setBusy(name); setErr(null);
    try { await api.pushArtifact(device.id, name); reload(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(null); }
  }

  return (
    <tr>
      <td>
        <Link href={`/devices/${device.id}`}>{device.name}</Link>
        <div className="muted">{device.model_name}</div>
      </td>
      <td>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {configured.map((name) => (
            <button key={name} onClick={() => push(name)} disabled={busy !== null}>
              {busy === name ? `Pushing to ${name}…` : `Push to ${name}`}
            </button>
          ))}
          <a href={api.artifactUrl(device.id)} target="_blank" rel="noreferrer" style={{ alignSelf: "center" }}>View JSON</a>
        </div>
        {err && <div className="muted">Error: {err}</div>}
      </td>
      <td className="muted">
        {last ? (
          <>
            {last.integration} · {new Date(last.pushed_at).toLocaleString()}
            <div><code>{last.prefix}</code></div>
          </>
        ) : "never"}
      </td>
    </tr>
  );
}

export default function Integrations() {
  const { data: integrations, error } = useApi(api.integrations);
  const { data: devices } = useApi(api.devices);
  const configured = (integrations ?? []).filter((i) => i.configured).map((i) => i.name);

  return (
    <>
      <h1>Integrations</h1>
      {error && <p className="muted">API unreachable: {error}</p>}
      {integrations?.map((i) => (
        <div key={i.name} className="panel">
          <strong style={{ textTransform: "capitalize" }}>{i.name}</strong>{" "}
          <span className="muted">{i.configured ? "configured" : "not configured"}</span>
        </div>
      ))}
      <p className="muted">Add or change API keys in <a href="/settings">Settings</a>.</p>

      <div className="panel">
        <h3>Push robot artifacts</h3>
        {configured.length === 0 ? (
          <p className="muted">Add an API key in <a href="/settings">Settings</a> to enable pushing.</p>
        ) : devices?.length === 0 ? (
          <p className="muted">No robots yet. <Link href="/onboarding">Add one</Link>, then push its artifact here.</p>
        ) : (
          <table>
            <thead><tr><th>Robot</th><th>Push</th><th>Last push</th></tr></thead>
            <tbody>
              {devices?.map((d) => <DeviceRow key={d.id} device={d} configured={configured} />)}
            </tbody>
          </table>
        )}
        <p className="muted">
          Each push uploads <code>twin_artifact.json</code> and <code>metadata.json</code> to Alloy Storage under{" "}
          <code>uploads/sdk-uploads/alloyed-forces/&lt;robot&gt;/&lt;version&gt;/</code>.
        </p>
      </div>
    </>
  );
}
