"use client";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/store";
import { ITEMS } from "@/lib/ai/engine";
import { bdt, fmtTime, num } from "@/lib/format";
import type { Approval } from "@/types/domain";
import { Badge, EngineBadge, PriorityBadge, VerdictBadge } from "./Badges";
import { GateList } from "./ResultSummary";
import { Modal } from "./Overlay";
import { TraceTimeline } from "./TraceTimeline";

/** Shared queue. `focusIncidentId` narrows it to one incident. */
export function ApprovalQueue({ focusIncidentId, showDecided = true }: { focusIncidentId?: string; showDecided?: boolean }) {
  const { state, can, setRole } = useStore();
  const all = state.approvals.filter((a) => !focusIncidentId || a.incidentId === focusIncidentId);
  const rank = (a: Approval) => a.result.answer.severity;
  const pending = all.filter((a) => a.status === "pending").sort((a, b) => rank(b) - rank(a));
  const decided = all.filter((a) => a.status !== "pending");
  return (
    <section aria-label="Approval queue" data-testid="approval-queue" className="space-y-4">
      {!can("approve") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <span>Only the Operations Admin can decide. You can read the evidence.</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setRole("admin")}>Switch to Operations Admin</button>
        </div>
      )}
      {pending.length === 0 && <div className="card flex flex-col items-center gap-2 p-8 text-center"><ShieldCheck className="text-river-600" aria-hidden /><p className="font-medium">Nothing is waiting for a decision</p><p className="muted">New items arrive when a run fires a gate. Reset the demo data to bring the first four back.</p></div>}
      {pending.map((a) => <PendingCard key={a.id} a={a} />)}
      {showDecided && decided.length > 0 && (
        <div className="space-y-2"><h3 className="text-sm font-semibold text-slate-700">Decided</h3>{decided.map((a) => <DecidedCard key={a.id} a={a} />)}</div>
      )}
    </section>
  );
}

function PendingCard({ a }: { a: Approval }) {
  const { approve, reject, releaseQuarantine, mergeQuarantine, can, state } = useStore();
  const ans = a.result.answer;
  const [qty, setQty] = useState<number[]>(() => ans.allocations.map((x) => x.qty));
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const ok = can("approve");
  const inc = state.incidents.find((i) => i.id === a.incidentId);
  const values = ans.allocations.map((x, i) => qty[i] ?? x.qty);
  const invalid = values.some((q, i) => !Number.isFinite(q) || q < 0 || q > ans.allocations[i].maxQty) || (ans.allocations.length > 0 && values.every((q) => !q));
  return (
    <article className="card p-5" data-testid={`approval-${a.incidentId}`}>
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge priority={ans.priority} score={ans.severity} /><VerdictBadge verdict={a.result.safetyVerdict.status} /><EngineBadge engine={a.result.engine} />
        <span className="ml-auto text-xs text-slate-600">{fmtTime(a.createdAt)}</span>
      </div>
      <h3 className="mt-3 font-semibold">{a.incidentId}: {a.title}</h3>
      <p className="muted">{inc ? `${inc.upazila}, ` : ""}{a.district} · {bdt(ans.valueBdt)}</p>
      <p className="mt-2 text-sm">{ans.rulePlan}</p>
      <div className="mt-3"><GateList result={a.result} /></div>
      {ans.allocations.length > 0 && (
        <div className="mt-4 overflow-x-auto"><table className="w-full"><thead><tr className="border-b border-slate-200"><th className="th">Source and item</th><th className="th text-right">Release</th><th className="th text-right">Stock before</th><th className="th text-right">Stock after</th></tr></thead>
          <tbody>{ans.allocations.map((x, i) => {
            const before = state.sites.find((s) => s.id === x.siteId)?.stock.find((l) => l.item === x.item)?.qty ?? 0;
            return <tr key={i} className="border-b border-slate-100"><td className="td">{x.siteId}<br /><span className="text-xs text-slate-600">{ITEMS[x.item].name}</span></td>
              <td className="td text-right tabular-nums">{editing ? <input aria-label={`Quantity of ${ITEMS[x.item].name} from ${x.siteId}`} type="number" min={0} max={x.maxQty} value={Number.isFinite(values[i]) ? values[i] : ""} onChange={(e) => setQty(values.map((v, k) => (k === i ? Math.floor(e.target.valueAsNumber) : v)))} className="input ml-auto w-28 text-right" /> : num(values[i])}{editing && <span className="block text-xs text-slate-600">max {num(x.maxQty)}</span>}</td>
              <td className="td text-right tabular-nums">{num(before)}</td><td className="td text-right tabular-nums">{num(Math.max(0, before - (values[i] || 0)))}</td></tr>;
          })}</tbody></table></div>
      )}
      <details className="mt-3"><summary className="text-sm font-medium text-river-700">Evidence and agent trace</summary><div className="mt-3"><TraceTimeline result={a.result} defaultOpen={-1} /></div></details>
      <div className="mt-4 flex flex-wrap gap-2">
        {a.kind === "quarantine" ? (<>
          {ans.duplicateOf && <button type="button" disabled={!ok} className="btn-primary" onClick={() => mergeQuarantine(a.id)}>Merge into {ans.duplicateOf}</button>}
          <button type="button" disabled={!ok} className="btn-secondary" onClick={() => releaseQuarantine(a.id)}>Release from quarantine</button>
        </>) : (<>
          <button type="button" disabled={!ok || invalid || !ans.allocations.length} className="btn-primary" onClick={() => approve(a.id, { quantities: values })}>{editing ? "Approve edited quantity" : "Approve"}</button>
          {ans.allocations.length > 0 && <button type="button" disabled={!ok} className="btn-secondary" onClick={() => { if (editing) setQty(ans.allocations.map((x) => x.qty)); setEditing(!editing); }}>{editing ? "Cancel edit" : "Edit quantity"}</button>}
        </>)}
        <button type="button" disabled={!ok} className="btn-secondary" onClick={() => setRejecting(true)}>Reject</button>
      </div>
      {editing && invalid && <p className="mt-2 text-sm text-amber-900">Enter a quantity between 0 and the maximum shown, with at least one above 0.</p>}
      <Modal open={rejecting} onClose={() => setRejecting(false)} title={`Reject ${a.incidentId}`}
        footer={<><button type="button" className="btn-secondary" onClick={() => setRejecting(false)}>Cancel</button><button type="button" className="btn-primary" disabled={reason.trim().length < 5} onClick={() => { if (reject(a.id, reason)) setRejecting(false); }}>Reject with reason</button></>}>
        <label className="label" htmlFor={`reason-${a.id}`}>Reason (required, goes to the audit log)</label>
        <textarea id={`reason-${a.id}`} className="input min-h-24" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Example: the clinic register shows 40 vials still in stock" />
      </Modal>
    </article>
  );
}

function DecidedCard({ a }: { a: Approval }) {
  return (
    <article className="card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{a.incidentId}</span><Badge>{a.status[0].toUpperCase() + a.status.slice(1)}</Badge><span className="text-xs text-slate-600">{a.decidedBy}{a.decidedAt ? `, ${fmtTime(a.decidedAt)}` : ""}</span></div>
      {a.reason && <p className="mt-1 text-slate-700">Reason: {a.reason}</p>}
      {a.evidence && a.evidence.length > 0 && <ul className="mt-2 space-y-1 text-slate-700">{a.evidence.map((e) => <li key={e.siteId + e.item} className="tabular-nums">{e.siteId} {ITEMS[e.item].name}: {num(e.before)} before, {num(e.after)} after</li>)}</ul>}
    </article>
  );
}
