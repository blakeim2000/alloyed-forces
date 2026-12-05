/**
 * WORKSTREAM: failure-map UI
 * TODO: collapsible/zoomable graph view, search, filter by component, highlight
 * suspects from latest diagnosis, link nodes to the 3D twin.
 */
import type { FailureNode } from "@/lib/types";

export function FailureTree({ nodes }: { nodes: FailureNode[] }) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.id}>
          <strong>{n.title}</strong>
          {n.signals.length > 0 && <span className="muted"> · signals: {n.signals.join(", ")}</span>}
          {n.remediation && <div className="muted">→ {n.remediation}</div>}
          {n.children.length > 0 && <FailureTree nodes={n.children} />}
        </li>
      ))}
    </ul>
  );
}
