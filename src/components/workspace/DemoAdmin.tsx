"use client";
import Link from "next/link";
import { useState } from "react";
import { ApprovalQueue } from "@/components/ui/ApprovalQueue";
import { GateList, ResultSummary } from "@/components/ui/ResultSummary";
import { runEngine } from "@/lib/ai/engine";
import { buildRequest } from "@/lib/initial";
import { useStore, type RunOutcome } from "@/lib/store";
import type { RunResponse } from "@/types/domain";

type Key = "antivenom" | "corridor" | "threshold";
const SCENARIOS: { key: Key; title: string; incidentId: string; blurb: string }[] = [
  { key: "antivenom", title: "Approve high-value antivenom", incidentId: "INC-2044", blurb: "Run the agents, then decide on the release yourself." },
  { key: "corridor", title: "Close a corridor and reroute", incidentId: "INC-2044", blurb: "Close COR-05 and watch the agents plan around it." },
  { key: "threshold", title: "Raise the confidence threshold and watch the gate fire", incidentId: "INC-2042", blurb: "Run INC-2042 with a 0.90 threshold and compare it with 0.78." },
];

export function DemoAdmin() {
  const { state, hydrated, setRole, setActiveIncident, setCorridorStatus, runAgents, reset } = useStore();
  const [active, setActive] = useState<Key | null>(null);
  const [out, setOut] = useState<RunOutcome | null>(null);
  const [before, setBefore] = useState<RunResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const scenario = SCENARIOS.find((s) => s.key === active);
  const incident = state.incidents.find((i) => i.id === scenario?.incidentId);
  const decided = !!incident && (state.shipments.some((s) => s.incidentId === incident.id) || ["merged", "rejected"].includes(incident.status));
  const cor05 = state.corridors.find((c) => c.id === "COR-05");

  const start = async (key: Key, incidentId: string) => {
    setActive(key); setOut(null); setBefore(null); setFailed(false); setBusy(true);
    setRole("admin");
    setActiveIncident(incidentId);
    try {
      if (key === "corridor") setCorridorStatus("COR-05", "closed");
      const inc = state.incidents.find((i) => i.id === incidentId);
      if (key === "threshold" && inc) {
        setBefore(runEngine(buildRequest({ incident: inc, workflowId: "report-to-dispatch", incidents: state.incidents, sites: state.sites, corridors: state.corridors, kbDocs: state.kbDocs, memories: state.memories, settings: { ...state.settings, confidenceThreshold: 0.78 } })));
      }
      setOut(await runAgents({ incidentId, threshold: key === "threshold" ? 0.9 : undefined }));
    } catch { setFailed(true); } finally { setBusy(false); }
  };
  const answer = out?.response.answer;
  const fired = (r: RunResponse) => r.answer.gates.filter((g) => g.fired).map((g) => g.label).join(", ") || "none";

  return (
    <div className="page space-y-5">
      <header><h1 className="h1">Operations admin demo</h1><p className="muted">Three real decisions for Rezaul Karim. The full approval queue is below.</p></header>
      <div className="grid gap-3 md:grid-cols-3">
        {SCENARIOS.map((s) => (
          <section key={s.key} className="card flex min-w-0 flex-col gap-3 p-5">
            <h2 className="h2">{s.title}</h2><p className="muted flex-1">{s.blurb}</p>
            <button type="button" data-testid={`scenario-${s.key}`} className="btn-primary" disabled={!hydrated || busy} onClick={() => start(s.key, s.incidentId)}>{busy && active === s.key ? "Running" : "Start scenario"}</button>
          </section>
        ))}
      </div>
      {cor05?.status === "closed" && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span>COR-05 is closed.</span><button type="button" className="btn-secondary btn-sm" onClick={() => { setRole("admin"); setCorridorStatus("COR-05", "open"); }}>Reopen COR-05</button></div>
      )}
      {scenario && decided && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm"><span>{scenario.incidentId} has already been decided, so a new run moves no stock. Reset the demo data to decide it again.</span><button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => { reset(); setActive(null); setOut(null); setBefore(null); }}>Reset demo data</button></div>
      )}
      {busy && <p className="card p-4 text-sm" role="status">Agents running on {scenario?.incidentId}.</p>}
      {failed && <p role="alert" className="card p-4 text-sm">The run did not finish. Start the scenario again.</p>}
      {out && answer && scenario && (
        <div className="space-y-4" data-testid="scenario-result">
          {active === "corridor" && <p className="card p-4 text-sm">{answer.corridorId ? `With COR-05 ${cor05?.status === "closed" ? "closed" : "reopened since this run"}, the plan chose ${answer.corridorId}.` : "No open corridor was found, so the plan is held."}</p>}
          {active === "threshold" && before && (
            <div className="grid gap-3 lg:grid-cols-2">
              <section className="card min-w-0 space-y-2 p-4 text-sm"><h3 className="font-semibold">At 0.78 (rule engine preview, nothing saved)</h3><p>{before.answer.requiresApproval ? `Needs approval. Gates fired: ${fired(before)}.` : "Would auto-release. No gate fires."}</p><GateList result={before} /></section>
              <section className="card min-w-0 space-y-2 p-4 text-sm"><h3 className="font-semibold">At 0.90 (this run)</h3><p>{answer.requiresApproval ? `Needs approval. Gates fired: ${fired(out.response)}.` : "No gate fired."}</p><GateList result={out.response} /></section>
            </div>
          )}
          <ResultSummary result={out.response} />
          {active === "antivenom" && !decided && <ApprovalQueue focusIncidentId={scenario.incidentId} />}
          {active === "antivenom" && decided && <p className="card p-4 text-sm">Decision recorded. <Link href="/audit" className="text-river-700 underline">See it in the audit log</Link>.</p>}
        </div>
      )}
      <section className="space-y-3"><h2 className="h2">All approvals</h2><ApprovalQueue /></section>
    </div>
  );
}
