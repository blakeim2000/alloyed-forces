"use client";
/**
 * WORKSTREAM: debug ("I have this problem")
 * TODO: chat-style guided troubleshooting with follow-up questions, pick the
 * component on the twin, attach photo/video of the issue, mark resolved -> feeds fleet priors.
 */
import { use, useState } from "react";
import { DeviceTabs } from "@/components/DeviceTabs";
import { SuspectList } from "@/components/SuspectList";
import { Todo } from "@/components/Todo";
import { api } from "@/lib/api";
import type { Diagnosis } from "@/lib/types";

export default function DebugPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [text, setText] = useState("");
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  return (
    <>
      <h1>I have this problem</h1>
      <DeviceTabs id={id} />
      <div className="panel" style={{ display: "grid", gap: 8 }}>
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Describe what's going wrong, e.g. 'elbow jitters when lifting'" />
        <button onClick={() => api.reportProblem(id, text).then(setDiag)} disabled={!text}>Find likely causes</button>
      </div>
      {diag && <div className="panel"><SuspectList suspects={diag.suspects} /></div>}
      <Todo>guided follow-up questions, select component on twin, attach media, mark resolved</Todo>
    </>
  );
}
