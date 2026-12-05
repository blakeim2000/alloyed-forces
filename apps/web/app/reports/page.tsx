"use client";
/**
 * WORKSTREAM: reports
 * TODO: problems-over-time charts, per-model fleet breakdown, MTBF, export PDF/CSV.
 */
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function Reports() {
  const { data, error } = useApi(api.fleetReport);
  return (
    <>
      <h1>Fleet report</h1>
      {error && <p className="muted">API unreachable: {error}</p>}
      {data && (
        <div className="panel">
          <p>{data.device_count} devices · {data.diagnosis_count} diagnoses</p>
          <table><tbody>
            {data.top_failure_modes.map(([title, n]) => <tr key={title}><td>{title}</td><td>{n} devices</td></tr>)}
          </tbody></table>
        </div>
      )}
      <Todo>time-series charts, per-model breakdown, MTBF, export</Todo>
    </>
  );
}
