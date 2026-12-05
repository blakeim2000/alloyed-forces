"use client";
/**
 * WORKSTREAM: dashboard
 * TODO: configurable top-N, group by device/component, acknowledge/snooze,
 * severity x probability ranking, "what to address next" suggestions.
 */
import Link from "next/link";
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function Dashboard() {
  const { data, error } = useApi(() => api.topProblems(10));
  return (
    <>
      <h1>Top likely problems</h1>
      {error && <p className="muted">API unreachable: {error}</p>}
      {data?.length === 0 && <p className="muted">No diagnoses yet. Run one from a device page.</p>}
      <div className="panel">
        <table>
          <tbody>
            {data?.map((i) => (
              <tr key={i.device_id + i.suspect.failure_node_id}>
                <td><Link href={`/devices/${i.device_id}`}>{i.device_name}</Link></td>
                <td>{i.suspect.title}</td>
                <td>{(i.suspect.probability * 100).toFixed(0)}%</td>
                <td className="muted">{i.suspect.remediation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Todo>ranking by severity × probability, acknowledge/snooze, suggested actions</Todo>
    </>
  );
}
