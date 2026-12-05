import type {
  DashboardItem, Device, Diagnosis, FailureMap, FleetReport, IntegrationStatus, PushReceipt, SyncEvent,
} from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init);
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}
const json = (body: unknown): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

export const api = {
  onboard: (form: FormData) => req<Device>("/onboarding", { method: "POST", body: form }),
  devices: () => req<Device[]>("/devices"),
  device: (id: string) => req<Device>(`/devices/${id}`),
  failureMap: (id: string) => req<FailureMap>(`/devices/${id}/failure-map`),
  syncs: (id: string) => req<SyncEvent[]>(`/devices/${id}/syncs`),
  diagnose: (id: string) => req<Diagnosis>(`/devices/${id}/diagnose`, { method: "POST" }),
  reportProblem: (id: string, description: string, component_id?: string) =>
    req<Diagnosis>(`/devices/${id}/problems`, json({ description, component_id })),
  topProblems: (limit = 10) => req<DashboardItem[]>(`/dashboard/top-problems?limit=${limit}`),
  fleetReport: () => req<FleetReport>("/reports/fleet"),
  integrations: () => req<IntegrationStatus[]>("/integrations"),
  artifactUrl: (id: string) => `${API_URL}/devices/${id}/artifact`,
  pushArtifact: (id: string, name: string) =>
    req<PushReceipt>(`/devices/${id}/integrations/${name}/push`, { method: "POST" }),
  pushes: (id: string) => req<PushReceipt[]>(`/devices/${id}/integrations/pushes`),
};
