"use client";
/**
 * WORKSTREAM: 3d-twin + real-sync
 * TODO: subscribe to /devices/{id}/syncs/live websocket, live signal charts,
 * heat-map twin by latest diagnosis, component side panel on click.
 */
import { use, useState } from "react";
import { DeviceTabs } from "@/components/DeviceTabs";
import { IntegrationsPanel } from "@/components/IntegrationsPanel";
import { SuspectList } from "@/components/SuspectList";
import { Todo } from "@/components/Todo";
import { TwinViewer } from "@/components/TwinViewer";
import { api } from "@/lib/api";
import type { Component, Diagnosis } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function DevicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: device, error } = useApi(() => api.device(id), [id]);
  const { data: syncs } = useApi(() => api.syncs(id), [id]);
  const [selected, setSelected] = useState<Component | null>(null);
  const [diag, setDiag] = useState<Diagnosis | null>(null);

  if (error) return <p className="muted">{error}</p>;
  if (!device) return <p className="muted">Loading…</p>;

  const heat = Object.fromEntries((diag?.suspects ?? []).map((s) => [s.component_id ?? "", s.probability]));

  return (
    <>
      <h1>{device.name} <span className="muted" style={{ fontSize: 16 }}>{device.model_name}</span></h1>
      <DeviceTabs id={id} />
      <TwinViewer components={device.components} heat={heat} onSelect={setSelected} />
      {selected && <div className="panel"><strong>{selected.name}</strong> <span className="muted">· {selected.kind} · confidence {selected.confidence}</span></div>}

      <div className="panel">
        <h3>Real-sync</h3>
        <p className="muted">{syncs?.length ?? 0} sync events received.</p>
        <button onClick={() => api.diagnose(id).then(setDiag)}>Diagnose from syncs</button>
        {diag && <SuspectList suspects={diag.suspects} limit={5} />}
      </div>
      <IntegrationsPanel deviceId={id} />
      <Todo>live websocket sync stream, signal charts, component detail panel</Todo>
    </>
  );
}
