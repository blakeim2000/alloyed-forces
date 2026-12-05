import type { Suspect } from "@/lib/types";

export function SuspectList({ suspects, limit = 10 }: { suspects: Suspect[]; limit?: number }) {
  return (
    <table>
      <thead><tr><th>Likely problem</th><th>Component</th><th>P</th><th>Evidence</th><th>Fix</th></tr></thead>
      <tbody>
        {suspects.slice(0, limit).map((s) => (
          <tr key={s.failure_node_id}>
            <td>{s.title}</td><td>{s.component_id}</td><td>{(s.probability * 100).toFixed(0)}%</td>
            <td className="muted">{s.evidence.join("; ")}</td><td className="muted">{s.remediation}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
