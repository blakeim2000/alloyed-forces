"use client";
/**
 * Workspace settings: share link + per-workspace integration API keys.
 * Keys are verified against the platform on save and only ever shown masked.
 */
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { resetWorkspace, shareLink } from "@/lib/workspace";

export default function Settings() {
  const { data, error, reload } = useApi(api.settings);
  const [link, setLink] = useState("");
  const [alloyKey, setAlloyKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => setLink(shareLink()), []);

  async function save(value: string) {
    setBusy(true); setMsg(null);
    try {
      await api.updateSettings({ alloy_api_key: value });
      setAlloyKey("");
      setMsg(value ? "Alloy key verified and saved." : "Alloy key removed.");
      reload();
    } catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <h1>Settings</h1>

      <div className="panel">
        <h3>Your workspace</h3>
        <p className="muted">
          There are no accounts yet. Your robots live in a private workspace tied to this browser.
          Open this link on another device, or send it to a teammate, to share the workspace.
          <strong> Anyone with the link has full access,</strong> including pushing with your saved API keys.
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <input readOnly value={link} style={{ flex: 1 }} onFocus={(e) => e.target.select()} />
          <button onClick={() => navigator.clipboard.writeText(link)}>Copy</button>
        </div>
        <p>
          <a href="#" onClick={(e) => {
            e.preventDefault();
            if (confirm("Start a fresh, empty workspace on this browser? You can only get back to the current one with its share link.")) {
              resetWorkspace(); window.location.href = "/dashboard";
            }
          }}>Start a new workspace</a>
        </p>
      </div>

      <div className="panel">
        <h3>Alloy</h3>
        {error && <p className="muted">{error}</p>}
        <p className="muted">
          Create a key in Alloy: <strong>Storage → Data → API keys</strong>. Pushes from this workspace upload to
          your Alloy Storage under <code>alloyed-forces/</code>. The key is stored on our server unencrypted, so
          use one you can revoke.
        </p>
        <p>Current key: {data?.alloy_api_key ? <code>{data.alloy_api_key}</code> : <span className="muted">none</span>}</p>
        <form onSubmit={(e) => { e.preventDefault(); save(alloyKey.trim()); }} style={{ display: "flex", gap: 8 }}>
          <input type="password" autoComplete="off" placeholder="ak_…" value={alloyKey}
            onChange={(e) => setAlloyKey(e.target.value)} style={{ flex: 1 }} />
          <button disabled={busy || !alloyKey.trim()}>{busy ? "Checking…" : "Save key"}</button>
          {data?.alloy_api_key && (
            <button type="button" disabled={busy} onClick={() => save("")}
              style={{ background: "transparent", color: "inherit", border: "1px solid var(--border)" }}>Remove</button>
          )}
        </form>
        {msg && <p className="muted">{msg}</p>}
      </div>
    </>
  );
}
