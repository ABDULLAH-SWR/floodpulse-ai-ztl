"use client";
import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badges";
import { ResultSummary } from "@/components/ui/ResultSummary";
import { itemInText, ITEMS, incidentSeverity, priorityOf } from "@/lib/ai/engine";
import { num } from "@/lib/format";
import { LOCATIONS } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { ItemId, RunResponse } from "@/types/domain";
import { RoleNotice } from "./shared";
import { SidePanel } from "./SidePanel";

const SIGNALS = ["Field coordinator on site", "Union health worker register", "Clinic stock register", "SMS or phone call"];

export function Incidents() {
  const { state, can, hydrated, mask, setActiveIncident, runAgents } = useStore();
  const [q, setQ] = useState("");
  const [pri, setPri] = useState("");
  const [status, setStatus] = useState("");
  const [district, setDistrict] = useState("");
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState<Record<string, RunResponse>>({});

  const rows = state.incidents.map((i) => { const score = i.severity ?? incidentSeverity(i, state.corridors); return { i, score, p: priorityOf(score) }; }).sort((a, b) => b.score - a.score);
  const shown = rows.filter(({ i, p }) => (!q || `${i.id} ${i.title} ${i.upazila}`.toLowerCase().includes(q.toLowerCase())) && (!pri || p === pri) && (!status || i.status === status) && (!district || i.district === district));
  const sel = rows.find((r) => r.i.id === state.session.activeIncidentId) ?? rows[0];
  const inc = sel?.i;
  const result = inc ? results[inc.id] ?? state.approvals.find((a) => a.incidentId === inc.id && a.status === "pending")?.result ?? null : null;
  const run = async (id: string) => {
    setBusy(id);
    try { const out = await runAgents({ incidentId: id }); setResults((r) => ({ ...r, [id]: out.response })); } finally { setBusy(""); }
  };
  const pick = (label: string, value: string, set: (v: string) => void, opts: string[]) => (
    <select aria-label={label} className="input min-w-0" value={value} onChange={(e) => set(e.target.value)}>
      <option value="">{label}: all</option>{opts.map((o) => <option key={o} value={o}>{o.replace("_", " ")}</option>)}
    </select>
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)_24rem]">
      <section aria-label="Incident list" className="min-w-0 space-y-2">
        <input aria-label="Search incidents" className="input" placeholder="Search id, title or upazila" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid grid-cols-3 gap-2 xl:grid-cols-1">
          {pick("Priority", pri, setPri, ["P1", "P2", "P3", "P4"])}
          {pick("Status", status, setStatus, [...new Set(state.incidents.map((i) => i.status))])}
          {pick("District", district, setDistrict, [...new Set(state.incidents.map((i) => i.district))])}
        </div>
        <ul className="max-h-96 space-y-2 overflow-y-auto xl:max-h-[70dvh]">
          {shown.map(({ i, score, p }) => (
            <li key={i.id}><button type="button" aria-pressed={inc?.id === i.id} onClick={() => { setForm(false); setActiveIncident(i.id); }} className={`card w-full p-3 text-left ${inc?.id === i.id ? "border-river-600 bg-river-50" : ""}`}>
              <span className="flex flex-wrap gap-1"><PriorityBadge priority={p} score={score} /><StatusBadge status={i.status} /></span>
              <span className="mt-2 block break-words text-sm font-medium">{i.title}</span>
              <span className="text-xs text-slate-600">{i.id} · {i.upazila}</span>
            </button></li>
          ))}
        </ul>
        {!shown.length && <p className="muted">No incident matches these filters.</p>}
      </section>

      <section aria-label="Selected work" className="min-w-0 space-y-4">
        <div className="flex gap-2">
          <button type="button" className={`${form ? "btn-ghost" : "btn-secondary"} btn-sm`} aria-pressed={!form} onClick={() => setForm(false)}>Incident detail</button>
          <button type="button" className={`${form ? "btn-secondary" : "btn-ghost"} btn-sm`} aria-pressed={form} onClick={() => setForm(true)}><Plus size={14} aria-hidden /> New report</button>
        </div>
        {form ? <ReportForm onRun={(id, r) => { setResults((x) => ({ ...x, [id]: r })); setForm(false); }} /> : inc && (<>
          <article className="card space-y-3 p-5 text-sm">
            <div className="flex flex-wrap gap-2"><PriorityBadge priority={sel.p} score={sel.score} /><StatusBadge status={inc.status} /></div>
            <h2 className="h2">{inc.id}: {inc.title}</h2>
            <p className="muted">{inc.upazila}, {inc.district} · {num(inc.headcount)} people</p>
            <p className="whitespace-pre-wrap break-words">{mask(inc.text, inc)}</p>
            <p><strong>Needs:</strong> {inc.needs.map((n) => `${num(n.qty)} ${itemInText(n.item)}`).join(", ") || "none listed"}</p>
            <p><strong>Signals:</strong> {inc.signals.join(", ") || "none"}</p>
            <p><strong>Verification:</strong> {inc.verification === "verified" ? "Verified" : "Unverified"}</p>
            {inc.contact && <p className="break-words"><strong>Contact:</strong> {mask(`${inc.contact.name}, ${inc.contact.phone}${inc.contact.nid ? `, NID ${inc.contact.nid}` : ""}`, inc)}</p>}
            <button type="button" className="btn-primary" disabled={!hydrated || !!busy || !can("run")} onClick={() => run(inc.id)}>{busy === inc.id ? "Agents running" : "Run agents"}</button>
            <RoleNotice need="run" />
          </article>
          {result && <ResultSummary result={result} />}
        </>)}
      </section>

      <SidePanel incidentId={inc?.id ?? ""} result={result} />
    </div>
  );
}

function ReportForm({ onRun }: { onRun: (id: string, r: RunResponse) => void }) {
  const { can, hydrated, createIncident, runAgents } = useStore();
  const [upazila, setUpazila] = useState(LOCATIONS[0].upazila);
  const [text, setText] = useState("");
  const [needs, setNeeds] = useState<{ item: ItemId; qty: number }[]>([{ item: "ORS", qty: 0 }]);
  const [headcount, setHeadcount] = useState(0);
  const [signals, setSignals] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = [
    text.trim().length < 10 && "Describe the situation in at least 10 characters.",
    (!needs.length || needs.some((n) => !(n.qty > 0))) && "Every needs row requires a quantity above 0.",
    !(headcount > 0) && "Enter how many people are affected.",
  ].filter(Boolean) as string[];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.length) return;
    setBusy(true);
    try {
      const inc = createIncident({ upazila, text: text.trim(), needs, headcount, signals });
      const out = await runAgents({ incidentId: inc.id });
      onRun(inc.id, out.response);
    } finally { setBusy(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="card space-y-3 p-5">
      <h2 className="h2">New report</h2>
      <RoleNotice need="report" />
      <div><label className="label" htmlFor="r-up">Upazila</label><select id="r-up" className="input" value={upazila} onChange={(e) => setUpazila(e.target.value)}>{LOCATIONS.map((l) => <option key={l.upazila} value={l.upazila}>{l.upazila}, {l.district}</option>)}</select></div>
      <div><label className="label" htmlFor="r-text">What is happening</label><textarea id="r-text" className="input min-h-28" maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /><p className="text-xs text-slate-600">{text.length} of 4000</p></div>
      <fieldset className="space-y-2"><legend className="label">Needs</legend>
        {needs.map((n, k) => <div key={k} className="flex gap-2">
          <select aria-label={`Item ${k + 1}`} className="input min-w-0 flex-1" value={n.item} onChange={(e) => setNeeds(needs.map((x, j) => (j === k ? { ...x, item: e.target.value as ItemId } : x)))}>{Object.values(ITEMS).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
          <input aria-label={`Quantity ${k + 1}`} type="number" min={1} className="input w-24" value={n.qty || ""} onChange={(e) => setNeeds(needs.map((x, j) => (j === k ? { ...x, qty: Math.floor(Number(e.target.value)) } : x)))} />
          <button type="button" className="btn-ghost btn-sm" aria-label={`Remove row ${k + 1}`} disabled={needs.length === 1} onClick={() => setNeeds(needs.filter((_, j) => j !== k))}><Trash2 size={14} aria-hidden /></button>
        </div>)}
        <button type="button" className="btn-secondary btn-sm" disabled={needs.length >= 8} onClick={() => setNeeds([...needs, { item: "WATER_TAB", qty: 0 }])}><Plus size={14} aria-hidden /> Add item</button>
      </fieldset>
      <div><label className="label" htmlFor="r-head">People affected</label><input id="r-head" type="number" min={1} className="input" value={headcount || ""} onChange={(e) => setHeadcount(Math.floor(Number(e.target.value)))} /></div>
      <fieldset><legend className="label">Independent signals</legend>{SIGNALS.map((s) => <label key={s} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={signals.includes(s)} onChange={(e) => setSignals(e.target.checked ? [...signals, s] : signals.filter((x) => x !== s))} /> {s}</label>)}</fieldset>
      {tried && errors.length > 0 && <ul role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
      <button type="submit" className="btn-primary" disabled={!hydrated || busy || !can("report")}>{busy ? "Agents running" : "Submit and run agents"}</button>
    </form>
  );
}
