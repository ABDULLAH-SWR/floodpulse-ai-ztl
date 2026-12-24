"use client";
import { useState } from "react";
import { Lock, Play } from "lucide-react";
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { PERMISSIONS, useStore, type Permission, type RunOutcome } from "@/lib/store";
import { incidentSeverity, priorityOf } from "@/lib/ai/engine";
import { bdt, fmtTime } from "@/lib/format";
import type { Automation, Role } from "@/types/domain";
import { ApprovalQueue } from "@/components/ui/ApprovalQueue";
import { EngineBadge } from "@/components/ui/Badges";
import { CommitSlider, RoleNotice, Toggle } from "./common";

const AGENTS = [
  { id: "triage", name: "Triage Sentinel", job: "Scores severity and extracts signals." },
  { id: "stock", name: "Stock and SOP Verifier", job: "Checks stock, safety floors, eligibility and duplicates." },
  { id: "dispatch", name: "Corridor and Dispatch Optimizer", job: "Picks the source site and corridor." },
] as const;
const ROLES: [Role, string][] = [["user", "End user"], ["admin", "Operations Admin"], ["auditor", "Auditor"]];
const PERMS: Record<Permission, string> = { report: "Submit reports", run: "Run agents", approve: "Approve or reject", configure: "Change policy and automations", editKb: "Edit knowledge base", purge: "Purge citizen data", export: "Export records" };

export function AdminView() {
  const { state, can, updateSettings } = useStore();
  const s = state.settings;
  const admin = can("configure");
  const priorities = (["P1", "P2", "P3", "P4"] as const).map((p) => ({ name: p, count: state.incidents.filter((i) => priorityOf(i.severity ?? incidentSeverity(i, state.corridors)) === p).length }));
  const gateNames = { severity: "Severity", value: "Value", cold: "Cold chain", confidence: "Confidence", guardian: "Guardian" } as const;
  const gates = Object.entries(gateNames).map(([id, name]) => ({ name, count: state.approvals.reduce((n, a) => n + a.result.answer.gates.filter((g) => g.id === id && g.fired).length, 0) }));
  return (
    <div className="page space-y-8">
      <div><h1 className="h1">Admin</h1><p className="muted">Decide risky items, set policy and run automations.</p></div>
      {!admin && <RoleNotice text="Controls on this page are read-only for your role." />}
      <section className="space-y-3"><h2 className="h2">Approval queue</h2><ApprovalQueue /></section>

      <section className="space-y-3">
        <h2 className="h2">Thresholds</h2>
        <div className="card grid gap-5 p-5 sm:grid-cols-2">
          <CommitSlider id="conf" label="Confidence threshold" min={0.5} max={0.99} step={0.01} value={s.confidenceThreshold} disabled={!admin} format={(v) => v.toFixed(2)} onCommit={(v) => updateSettings({ confidenceThreshold: v })} />
          <CommitSlider id="limit" label="Value limit for auto-release" min={50000} max={250000} step={10000} value={s.valueLimitBdt} disabled={!admin} format={bdt} onCommit={(v) => updateSettings({ valueLimitBdt: v })} />
          <p className="text-sm"><Lock size={14} className="mr-1 inline" aria-hidden /><strong>Cold-chain limit: {s.coldMaxHours} hours.</strong> Fixed policy. A longer limit would let temperature-sensitive stock travel without review and risk spoiled doses.</p>
          <p className="text-sm"><Lock size={14} className="mr-1 inline" aria-hidden /><strong>Severity gate: {s.severityGate}.</strong> Fixed policy. A life-critical case always gets a named human decision, so this cannot be raised.</p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Agents</h2>
        <p className="muted">Turning an agent off does not skip its check. It forces human review of the runs that would have relied on it.</p>
        <ul className="card divide-y divide-slate-200">
          {AGENTS.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0"><p className="font-medium">{a.name}</p><p className="muted">{a.job}</p></div>
              <Toggle label={a.name} on={s.agents[a.id]} disabled={!admin} onChange={(on) => updateSettings({ agents: { ...s.agents, [a.id]: on } })} />
            </li>
          ))}
          <li className="flex items-center justify-between gap-4 px-5 py-3">
            <div className="min-w-0"><p className="font-medium">Guardian</p><p className="muted">Locked on. It redacts personal data and blocks injected instructions before any model call.</p></div>
            <Toggle label="Guardian, locked on" on disabled onChange={() => undefined} />
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Automations</h2>
        <div className="grid gap-4 lg:grid-cols-2">{state.automations.map((a) => <AutomationCard key={a.id} a={a} />)}</div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Role permissions</h2>
        <p className="muted">Client-side simulation. There is no sign-in, so these rules are not a security boundary.</p>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[28rem]">
            <thead><tr className="border-b border-slate-200"><th className="th">Permission</th>{ROLES.map(([r, n]) => <th key={r} className="th">{n}</th>)}</tr></thead>
            <tbody>{(Object.keys(PERMS) as Permission[]).map((p) => <tr key={p} className="border-b border-slate-100"><td className="td">{PERMS[p]}</td>{ROLES.map(([r]) => <td key={r} className="td">{PERMISSIONS[p].includes(r) ? "Yes" : "No"}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <Chart title="Incidents by priority" x="Priority" y="Incidents" data={priorities} />
        <Chart title="Gate reasons across approvals" x="Gate" y="Times fired" data={gates} />
      </section>
    </div>
  );
}

function Chart({ title, x, y, data }: { title: string; x: string; y: string; data: { name: string; count: number }[] }) {
  const summary = `${title}: ${data.map((d) => `${d.name} ${d.count}`).join(", ")}.`;
  return (
    <figure className="card min-w-0 p-4">
      <h2 className="h2">{title}</h2>
      <div className="h-64 w-full" role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height: 256 }}>
          <BarChart data={data} margin={{ top: 20, right: 8, left: 4, bottom: 20 }}>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="name" interval={0} tick={{ fontSize: 11 }} label={{ value: x, position: "insideBottom", offset: -12, fontSize: 12 }} />
            <YAxis allowDecimals={false} width={44} tick={{ fontSize: 11 }} label={{ value: y, angle: -90, position: "insideLeft", fontSize: 12 }} />
            <Bar dataKey="count" fill="#14666e" isAnimationActive={false}><LabelList dataKey="count" position="top" fontSize={12} /></Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="muted">{summary}</figcaption>
    </figure>
  );
}

function AutomationCard({ a }: { a: Automation }) {
  const { can, updateAutomation, runAutomation } = useStore();
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<RunOutcome | null>(null);
  const admin = can("configure");
  const run = async () => {
    setBusy(true);
    try { setOut(await runAutomation(a.id)); } finally { setBusy(false); }
  };
  return (
    <article className="card min-w-0 space-y-3 p-5" data-testid={`automation-${a.id}`}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 font-semibold">{a.id}: {a.name}</h3>
        <Toggle label={`Enable ${a.name}`} on={a.enabled} disabled={!admin} onChange={(enabled) => updateAutomation(a.id, { enabled })} />
      </div>
      <ol className="space-y-1 border-l-2 border-river-200 pl-3 text-sm">
        {([["Trigger", a.trigger], ["Condition", a.condition], ["Multi-agent action", a.action], ["HITL gate", a.gate], ["Audit log", a.audit]] as const).map(([k, v]) => <li key={k}><span className="font-medium">{k}:</span> {v}</li>)}
      </ol>
      <CommitSlider id={`conf-${a.id}`} label="Confidence needed" min={0.5} max={0.99} step={0.01} value={a.confidence} disabled={!admin} format={(v) => v.toFixed(2)} onCommit={(confidence) => updateAutomation(a.id, { confidence })} />
      <p className="muted">Last run: {a.lastRun ? fmtTime(a.lastRun) : "never"}. {a.lastResult}</p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary btn-sm" data-testid={`run-${a.id}`} disabled={!admin || !a.enabled || busy} onClick={run}><Play size={14} aria-hidden /> {busy ? "Running" : "Run Now"}</button>
        {!a.enabled && <span className="muted">Turn it on to run.</span>}
        {out && !busy && <EngineBadge engine={out.response.engine} />}
      </div>
      {out && !busy && <p role="status" className="text-sm">{out.response.answer.rulePlan}</p>}
    </article>
  );
}
