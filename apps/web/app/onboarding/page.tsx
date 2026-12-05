"use client";
/**
 * WORKSTREAM: onboarding
 * TODO: drag-and-drop multi-photo upload with previews, model-name autocomplete
 * from catalog, progress UI while mapping runs (status=processing), guided
 * photo checklist (front/back/joints/labels).
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";

export default function Onboarding() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try {
      const d = await api.onboard(new FormData(e.currentTarget));
      router.push(`/devices/${d.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }

  return (
    <>
      <h1>Add a robot</h1>
      <form onSubmit={submit} className="panel" style={{ display: "grid", gap: 12, maxWidth: 480 }}>
        <label>Model name<br /><input name="model_name" required placeholder="e.g. SO-100 arm" style={{ width: "100%" }} /></label>
        <label>Nickname<br /><input name="name" placeholder="optional" style={{ width: "100%" }} /></label>
        <label>Photos<br /><input name="photos" type="file" accept="image/*" multiple /></label>
        <button disabled={busy}>{busy ? "Mapping components…" : "Upload & build twin"}</button>
        {err && <div className="muted">Error: {err}</div>}
      </form>
      <Todo>drag-drop uploads, photo checklist, model autocomplete, async mapping progress</Todo>
    </>
  );
}
