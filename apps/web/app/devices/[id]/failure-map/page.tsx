"use client";
import { use } from "react";
import { DeviceTabs } from "@/components/DeviceTabs";
import { FailureTree } from "@/components/FailureTree";
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function FailureMapPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, error } = useApi(() => api.failureMap(id), [id]);
  return (
    <>
      <h1>Failure map</h1>
      <DeviceTabs id={id} />
      {error && <p className="muted">{error}</p>}
      {data && <div className="panel"><span className="muted">v{data.version}</span><FailureTree nodes={data.roots} /></div>}
      <Todo>graph visualization, search/filter, link nodes to twin, regenerate button</Todo>
    </>
  );
}
