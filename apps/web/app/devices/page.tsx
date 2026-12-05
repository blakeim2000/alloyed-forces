"use client";
import Link from "next/link";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function Devices() {
  const { data, error } = useApi(api.devices);
  return (
    <>
      <h1>Devices</h1>
      {error && <p className="muted">API unreachable: {error}</p>}
      {data?.length === 0 && <p className="muted">No robots yet. <Link href="/onboarding">Add one →</Link></p>}
      {data?.map((d) => (
        <Link key={d.id} href={`/devices/${d.id}`} className="panel" style={{ display: "block", color: "inherit" }}>
          <strong>{d.name}</strong> <span className="muted">· {d.model_name} · {d.components.length} components · {d.status}</span>
        </Link>
      ))}
    </>
  );
}
