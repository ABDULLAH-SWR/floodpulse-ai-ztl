"use client";
import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { redactPii } from "@/lib/ai/pii";
import { fmtDate, fmtTime } from "@/lib/format";
import type { KbDoc } from "@/types/domain";
import { DocDrawer, Drawer, Modal } from "@/components/ui/Overlay";
import { KbDocForm } from "@/components/ui/KbDocForm";
import { download, RoleNotice, Toggle } from "./common";

const SCHEMA: [string, string, string, string][] = [
  ["Incident", "id, upazila, needs, headcount, status, contact", "Yes: report text and contact", "Browser local storage"],
  ["Site", "id, name, district, stock lines", "No", "Browser local storage"],
  ["Corridor", "id, from, to, status, transit hours", "No", "Browser local storage"],
  ["KbDoc", "id, title, body, version, owner, tags", "No", "Browser local storage"],
  ["Memory", "id, text, pinned, effect", "Possible in free text", "Browser local storage"],
  ["Approval", "id, incidentId, status, result, decidedBy", "Redacted run result; staff names", "Browser local storage"],
  ["Shipment", "id, incidentId, allocations, timeline", "No citizen data", "Browser local storage"],
  ["AuditEntry", "id, at, actor, action, target, prevHash, hash", "Details are redacted before sealing", "Browser local storage"],
];
const RESIDENCY = ["BD-Dhaka / South Asia", "EU-Frankfurt", "US-East", "Local Edge"];
const LABEL = "Simulated Policy Control (Production Blueprint)";
const STEPS = ["Report", "Redaction", "Retrieval", "Plan", "Approval", "Shipment", "Audit"];

export function DataView() {
  const { state, can, deleteKbDoc, purge, updateSettings, logAudit, toast, setRole } = useStore();
  const [view, setView] = useState<KbDoc | null>(null);
  const [edit, setEdit] = useState<KbDoc | null>(null);
  const [remove, setRemove] = useState<KbDoc | null>(null);
  const [purging, setPurging] = useState(false);
  const s = state.settings;
  const admin = can("configure");
  const options = RESIDENCY.includes(s.residency) ? RESIDENCY : [s.residency, ...RESIDENCY];
  const days = [...new Set([30, 90, 180, 365, s.retentionDays])].sort((a, b) => a - b);

  const exportData = () => {
    const names = state.incidents.flatMap((i) => (i.contact ? [i.contact.name] : []));
    const json = state.role === "auditor"
      ? JSON.stringify(state, (k, v: unknown) => (k === "contact" ? undefined : typeof v === "string" && k !== "hash" && k !== "prevHash" ? redactPii(v, names).text : v), 2)
      : JSON.stringify(state, null, 2);
    download("floodpulse-data.json", json, "application/json");
    logAudit({ action: "Export", target: "Full data set", detail: state.role === "auditor" ? "Redacted copy without contact fields." : "Full copy of the data held in this browser." });
    toast("Data exported");
  };

  return (
    <div className="page space-y-8">
      <div><h1 className="h1">Data</h1><p className="muted">Policies the agents cite, what is stored, and your controls over it.</p></div>
      {!admin && <RoleNotice text="Only the Operations Admin can change policies, settings or purge data." />}
      <section className="card p-5"><h2 className="h2 mb-3">Add a policy</h2><KbDocForm /></section>

      <section className="space-y-3">
        <h2 className="h2">Knowledge base</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[52rem]" data-testid="kb-table">
            <thead><tr className="border-b border-slate-200">{["ID", "Title", "Version", "Owner", "Tags", "In effect from", "Actions"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{state.kbDocs.map((d) => (
              <tr key={d.id} className="border-b border-slate-100">
                <td className="td whitespace-nowrap font-medium">{d.id}</td><td className="td">{d.title}</td><td className="td">{d.version}</td><td className="td">{d.owner}</td><td className="td">{d.tags.join(", ")}</td><td className="td whitespace-nowrap">{fmtDate(d.effectiveDate)}</td>
                <td className="td"><div className="flex gap-1">
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setView(d)}>View</button>
                  <button type="button" className="btn-ghost btn-sm" disabled={!can("editKb")} onClick={() => setEdit(d)}>Edit</button>
                  <button type="button" className="btn-ghost btn-sm" disabled={!can("editKb")} onClick={() => setRemove(d)}>Delete</button>
                </div></td>
              </tr>
            ))}
            {!state.kbDocs.length && <tr><td className="td" colSpan={7}>No policies yet. Add one above.</td></tr>}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Schema</h2>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[44rem]">
            <thead><tr className="border-b border-slate-200">{["Record", "Key fields", "Citizen data", "Stored in"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{SCHEMA.map((r) => <tr key={r[0]} className="border-b border-slate-100">{r.map((c, i) => <td key={i} className="td">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Data lineage</h2>
        <div className="card overflow-x-auto p-4">
          <svg viewBox="0 0 870 60" className="h-auto w-full min-w-[40rem]" role="img" aria-label={`Data lineage: ${STEPS.join(", then ")}.`}>
            {STEPS.map((t, i) => (
              <g key={t} transform={`translate(${i * 126} 10)`}>
                <rect width="102" height="40" rx="8" fill="#eef8f8" stroke="#14666e" />
                <text x="51" y="25" textAnchor="middle" fontSize="14" fill="#0f172a">{t}</text>
                {i < STEPS.length - 1 && <path d="M104 20h18m-6-5l6 5-6 5" fill="none" stroke="#14666e" strokeWidth="2" />}
              </g>
            ))}
          </svg>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="h2">Your data</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-secondary" data-testid="export-data" disabled={!can("export")} onClick={exportData}><Download size={16} aria-hidden /> Export My Data (JSON)</button>
          <button type="button" className="btn-secondary" data-testid="purge-button" disabled={!can("purge")} onClick={() => setPurging(true)}><Trash2 size={16} aria-hidden /> Right-to-Delete / Purge</button>
        </div>
        {!can("export") && <button type="button" className="btn-ghost btn-sm" onClick={() => setRole("auditor")}>Switch to Auditor to export a redacted copy</button>}
        {state.purgedAt && <p className="muted">Last purge: {fmtTime(state.purgedAt)}</p>}
      </section>

      <section className="space-y-3">
        <h2 className="h2">Data policy</h2>
        <div className="card divide-y divide-slate-200">
          <div className="p-4"><label className="label" htmlFor="residency">Data residency</label><p className="muted mb-2">{LABEL}</p>
            <select id="residency" className="input max-w-xs" value={s.residency} disabled={!admin} onChange={(e) => updateSettings({ residency: e.target.value })}>{options.map((o) => <option key={o}>{o}</option>)}</select></div>
          <div className="p-4"><label className="label" htmlFor="retention">Retention days</label><p className="muted mb-2">{LABEL}</p>
            <select id="retention" className="input max-w-xs" value={s.retentionDays} disabled={!admin} onChange={(e) => updateSettings({ retentionDays: Number(e.target.value) })}>{days.map((d) => <option key={d} value={d}>{d} days</option>)}</select></div>
          <div className="flex items-center justify-between gap-4 p-4"><div><p className="label">Zero-model-training</p><p className="muted">{LABEL}</p></div>
            <Toggle label="Zero-model-training" on={s.zeroTraining} disabled={!admin} onChange={(zeroTraining) => updateSettings({ zeroTraining })} /></div>
        </div>
      </section>

      <DocDrawer doc={view} onClose={() => setView(null)} />
      <Drawer open={!!edit} onClose={() => setEdit(null)} title={edit ? `Edit ${edit.id}` : "Edit policy"}>
        {edit && <KbDocForm key={edit.id} doc={edit} onSaved={() => setEdit(null)} />}
      </Drawer>
      <Modal open={!!remove} onClose={() => setRemove(null)} title={`Delete ${remove?.id ?? "policy"}`}
        footer={<><button type="button" className="btn-secondary" onClick={() => setRemove(null)}>Cancel</button><button type="button" className="btn-primary" onClick={() => { if (remove) deleteKbDoc(remove.id); setRemove(null); }}>Delete policy</button></>}>
        <p>{remove?.title} will no longer be retrieved or cited by new runs.</p>
      </Modal>
      <Modal open={purging} onClose={() => setPurging(false)} title="Purge citizen data"
        footer={<><button type="button" className="btn-secondary" onClick={() => setPurging(false)}>Cancel</button><button type="button" className="btn-primary" onClick={() => { purge(); setPurging(false); }}>Purge now</button></>}>
        <p>This removes contact fields, redacts report text and clears session and episodic memory. The audit log, which holds no citizen data, is kept. You cannot undo this.</p>
      </Modal>
    </div>
  );
}
