"use client";
import { Check, Circle, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ResultSummary } from "@/components/ui/ResultSummary";
import { TraceTimeline } from "@/components/ui/TraceTimeline";
import { useStore, type RunOutcome } from "@/lib/store";
import type { WorkflowId } from "@/types/domain";

const SCENARIOS: { key: string; title: string; incidentId: string; workflowId: WorkflowId; blurb: string }[] = [
  { key: "tahirpur", title: "Diarrhoea surge in Tahirpur", incidentId: "INC-2041", workflowId: "report-to-dispatch", blurb: "A field report becomes a scored, routed and checked dispatch." },
  { key: "khaliajuri", title: "Insulin running out in Khaliajuri", incidentId: "INC-2047", workflowId: "clinic-rebalance", blurb: "Find a donor and a corridor that keeps insulin within its cold-chain limit." },
  { key: "fulchhari", title: "Suspicious request from Fulchhari", incidentId: "REQ-2052", workflowId: "verify-quarantine", blurb: "Check an unverified bulk request for overlap and injected instructions." },
];

export function DemoUser() {
  const { state, hydrated, mask, setRole, setActiveIncident, runAgents } = useStore();
  const [active, setActive] = useState<string | null>(null);
  const [out, setOut] = useState<RunOutcome | null>(null);
  const [failed, setFailed] = useState(false);
  const scenario = SCENARIOS.find((s) => s.key === active);
  const incident = state.incidents.find((i) => i.id === scenario?.incidentId);
  const start = async (s: (typeof SCENARIOS)[number]) => {
    setActive(s.key); setOut(null); setFailed(false);
    setRole("user");
    setActiveIncident(s.incidentId);
    try { setOut(await runAgents({ incidentId: s.incidentId, workflowId: s.workflowId })); } catch { setFailed(true); }
  };
  const running = !!active && !out && !failed;
  const outcome = out && (out.approvalId ? (out.response.answer.quarantined ? "The request is quarantined. No stock moved and an admin must decide." : "A gate fired, so the plan is waiting in the approval queue.")
    : out.shipmentId ? `No gate fired. Shipment ${out.shipmentId} was created.` : "This incident already had a decision, so the plan was recalculated and no stock moved.");
  const steps = scenario ? [
    { label: "You are now Nasrin Akter, field coordinator.", done: true },
    { label: `Report ${scenario.incidentId} opened: ${incident ? mask(incident.title, incident) : "not found"}.`, done: !!incident },
    { label: "Agents score the report, check stock and procedures, compare corridors and apply the safety checks.", done: !!out },
    { label: outcome ?? "The result is recorded.", done: !!out },
  ] : [];
  return (
    <div className="page space-y-5">
      <header><h1 className="h1">Field coordinator demo</h1><p className="muted">Each button runs the real agents against the demo data.</p></header>
      <div className="grid gap-3 md:grid-cols-3">
        {SCENARIOS.map((s) => (
          <section key={s.key} className="card flex min-w-0 flex-col gap-3 p-5">
            <h2 className="h2">{s.title}</h2><p className="muted flex-1">{s.blurb}</p>
            <button type="button" data-testid={`scenario-${s.key}`} className="btn-primary" disabled={!hydrated || running} onClick={() => start(s)}>{running && active === s.key ? "Running" : "Start scenario"}</button>
          </section>
        ))}
      </div>
      {scenario && (
        <ol className="card space-y-3 p-5 text-sm" aria-live="polite">
          {steps.map((s, i) => {
            const current = !s.done && steps.findIndex((x) => !x.done) === i;
            return <li key={i} className="flex items-start gap-3">{s.done ? <Check size={18} className="shrink-0 text-river-600" aria-hidden /> : current && running ? <LoaderCircle size={18} className="shrink-0 animate-spin text-river-600" aria-hidden /> : <Circle size={18} className="shrink-0 text-slate-400" aria-hidden />}<span><strong>{s.done ? "Done: " : current && running ? "In progress: " : "Waiting: "}</strong>{s.label}</span></li>;
          })}
        </ol>
      )}
      {failed && <p role="alert" className="card p-4 text-sm">The run did not finish. Reset the demo data from the header or start the scenario again.</p>}
      {out && (
        <div className="space-y-4" data-testid="scenario-complete">
          <ResultSummary result={out.response} />
          <TraceTimeline result={out.response} />
          <div className="card flex flex-wrap items-center gap-3 p-5 text-sm">
            <span className="min-w-0 flex-1">Next: {out.approvalId ? "decide on this item as the Operations Admin." : "see how an admin reviews risky decisions."}</span>
            <Link href="/demo-admin" className="btn-primary">Open the admin demo</Link>
            <Link href="/app" className="btn-secondary">Open the workspace</Link>
          </div>
        </div>
      )}
    </div>
  );
}
