"use client";
import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/store";
import { itemInText, ITEMS } from "@/lib/ai/engine";
import { bdt, fmtTime, num } from "@/lib/format";
import type { ChainResult } from "@/lib/chain";
import type { AuditEntry } from "@/types/domain";
import { VerdictBadge } from "@/components/ui/Badges";
import { Drawer } from "@/components/ui/Overlay";
import { download, useSafeText } from "./common";

const FIELDS = ["actor", "agent", "action", "verdict", "district"] as const;
type Field = (typeof FIELDS)[number];
const COLUMNS = ["id", "at", "actor", "role", "agent", "action", "target", "district", "verdict", "detail", "prevHash", "hash"] as const;
const valueOf = (e: AuditEntry, f: Field) => e[f] ?? "none";
const cell = (v: string) => `"${(/^[\s]*[=+\-@]|^[\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;

export function AuditView() {
  const { state, can, verify, logAudit, toast, setRole } = useStore();
  const safe = useSafeText();
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<Record<Field, string>>({ actor: "", agent: "", action: "", verdict: "", district: "" });
  const [open, setOpen] = useState<AuditEntry | null>(null);
  const [chain, setChain] = useState<ChainResult | null>(null);
  const [ledger, setLedger] = useState(false);

  const needle = q.trim().toLowerCase();
  const rows = state.audit
    .map((e) => ({ ...e, detail: safe(e.detail) }))
    .filter((e) => FIELDS.every((f) => !filters[f] || valueOf(e, f) === filters[f]))
    .filter((e) => !needle || [e.id, e.actor, e.role, e.agent, e.action, e.target, e.district, e.verdict, e.detail, e.hash].join(" ").toLowerCase().includes(needle))
    .reverse();

  const exportRows = (kind: "CSV" | "JSON") => {
    if (kind === "CSV") download("floodpulse-audit.csv", [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => cell(String(r[c] ?? ""))).join(","))].join("\r\n"), "text/csv;charset=utf-8");
    else download("floodpulse-audit.json", JSON.stringify(rows, null, 2), "application/json");
    logAudit({ action: "Export", target: "Audit log", detail: `${rows.length} entries exported as ${kind}.` });
    toast(`${rows.length} entries exported as ${kind}`);
  };

  return (
    <div className="page space-y-5">
      <div>
        <h1 className="h1">Audit</h1>
        <p className="muted">Trace any shipment to its report, rule and approver. This page is read-only. The hash chain is tamper-evident within this browser, not tamper-proof.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" data-testid="verify-chain" onClick={async () => setChain(await verify())}><ShieldCheck size={16} aria-hidden /> Verify chain</button>
        <button type="button" className="btn-secondary" aria-pressed={ledger} onClick={() => setLedger(!ledger)}>{ledger ? "Show full log" : "Public ledger"}</button>
        {!ledger && (<>
          <button type="button" className="btn-secondary" disabled={!can("export") || !rows.length} onClick={() => exportRows("CSV")}><Download size={16} aria-hidden /> Export CSV</button>
          <button type="button" className="btn-secondary" disabled={!can("export") || !rows.length} onClick={() => exportRows("JSON")}><Download size={16} aria-hidden /> Export JSON</button>
        </>)}
      </div>
      {!can("export") && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span>Exports are limited to the auditor and the Operations Admin.</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setRole("auditor")}>Switch to Auditor</button>
        </div>
      )}
      <p role="status" data-testid="verify-result" className={chain ? "card px-4 py-3 text-sm font-medium" : "sr-only"}>
        {chain && (chain.ok ? `Pass: ${num(chain.checked)} entries checked, the chain is intact.` : `Broken at ${chain.brokenAt} after ${num(chain.checked)} entries passed.`)}
      </p>
      {ledger ? <Ledger /> : (<>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="min-w-0"><label className="label" htmlFor="audit-q">Search</label><input id="audit-q" type="search" className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ID, target or text" /></div>
          {FIELDS.map((f) => (
            <div key={f} className="min-w-0">
              <label className="label" htmlFor={`audit-${f}`}>{f[0].toUpperCase() + f.slice(1)}</label>
              <select id={`audit-${f}`} className="input" value={filters[f]} onChange={(e) => setFilters({ ...filters, [f]: e.target.value })}>
                <option value="">All</option>
                {[...new Set(state.audit.map((e) => valueOf(e, f)))].sort().map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          ))}
        </div>
        <p className="muted" aria-live="polite">{num(rows.length)} of {num(state.audit.length)} entries. Select a row for the full record.</p>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[60rem]" data-testid="audit-table">
            <thead><tr className="border-b border-slate-200">{["Time", "Actor and role", "Agent", "Action", "Target", "District", "Verdict", "Detail", "Hash"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} className="cursor-pointer border-b border-slate-100 hover:bg-river-50" onClick={() => setOpen(e)}>
                  <td className="td whitespace-nowrap"><button type="button" className="text-river-700 underline" aria-label={`Open ${e.id}`}>{fmtTime(e.at)}</button></td>
                  <td className="td">{e.actor}<span className="block text-xs text-slate-600">{e.role}</span></td>
                  <td className="td">{e.agent ?? "Person"}</td><td className="td">{e.action}</td><td className="td whitespace-nowrap">{e.target}</td><td className="td">{e.district}</td>
                  <td className="td"><VerdictBadge verdict={e.verdict} /></td>
                  <td className="td min-w-56">{e.detail}</td>
                  <td className="td font-mono text-xs">{e.hash?.slice(0, 8) ?? "sealing"}</td>
                </tr>
              ))}
              {!rows.length && <tr><td className="td" colSpan={9}>No entries match these filters. Clear the search or set a filter back to All.</td></tr>}
            </tbody>
          </table>
        </div>
      </>)}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open ? `Entry ${open.id}` : "Entry"}>
        {open && <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-100 p-3 font-mono text-xs">{JSON.stringify(open, null, 2)}</pre>}
      </Drawer>
    </div>
  );
}

/** Citizen-free view: no names, no report text, no reasons. */
function Ledger() {
  const { state } = useStore();
  const hashFor = (...ids: string[]) => [...state.audit].reverse().find((e) => ids.includes(e.target))?.hash?.slice(0, 8) ?? "none";
  const items = (l: { item: keyof typeof ITEMS; qty: number }[]) => l.map((x) => `${num(x.qty)} ${itemInText(x.item)}`).join(", ") || "No items";
  const approvalFor = (incidentId: string) => state.approvals.find((a) => a.incidentId === incidentId);
  const refs = (incidentId: string) => approvalFor(incidentId)?.result.citations.map((c) => c.docId).join(", ") || "Not recorded";
  const shipments = state.shipments.map((s) => ({
    key: s.id, type: "Shipment", ref: s.id, date: s.timeline[0]?.at, district: s.district, items: items(s.allocations), value: s.valueBdt, rules: refs(s.incidentId),
    role: s.approvedBy === "Auto-release" ? "Auto-release, no gate fired" : "Operations Admin", hash: hashFor(s.id, s.incidentId),
  }));
  const decisions = state.approvals.filter((a) => a.kind === "quarantine" || a.status !== "pending").map((a) => ({
    key: a.id, type: a.kind === "quarantine" ? `Quarantine, ${a.status}` : `Decision, ${a.status}`, ref: a.incidentId, date: a.decidedAt ?? a.createdAt, district: a.district,
    items: items(state.incidents.find((i) => i.id === a.incidentId)?.needs ?? []), value: a.result.answer.valueBdt, rules: refs(a.incidentId),
    role: a.status === "pending" ? "Awaiting Operations Admin" : "Operations Admin", hash: hashFor(a.incidentId),
  }));
  const rows = [...shipments, ...decisions].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return (
    <div className="card overflow-x-auto" data-testid="public-ledger">
      <table className="w-full min-w-[56rem]">
        <thead><tr className="border-b border-slate-200">{["Date", "Record", "District", "Items", "Value", "Rule references", "Approver role", "Hash"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-slate-100">
              <td className="td whitespace-nowrap">{r.date ? fmtTime(r.date) : "none"}</td><td className="td">{r.type}<span className="block text-xs text-slate-600">{r.ref}</span></td>
              <td className="td">{r.district}</td><td className="td">{r.items}</td><td className="td whitespace-nowrap">{bdt(r.value)}</td><td className="td">{r.rules}</td><td className="td">{r.role}</td><td className="td font-mono text-xs">{r.hash}</td>
            </tr>
          ))}
          {!rows.length && <tr><td className="td" colSpan={8}>No shipments or decisions yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
