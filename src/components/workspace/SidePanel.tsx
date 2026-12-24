"use client";
import { Pin, PinOff, Trash2 } from "lucide-react";
import { useState } from "react";
import { TraceTimeline } from "@/components/ui/TraceTimeline";
import { ITEMS } from "@/lib/ai/engine";
import { fmtTime } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { ItemId, Memory, RunResponse } from "@/types/domain";
import { RoleNotice } from "./shared";
import { ShipmentList } from "./Shipments";

const TABS = ["Trace", "Memory", "Shipment"] as const;

export function SidePanel({ incidentId, result }: { incidentId: string; result: RunResponse | null }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Trace");
  return (
    <aside className="min-w-0 space-y-3">
      <div role="tablist" aria-label="Incident details" className="flex gap-1">
        {TABS.map((t) => <button key={t} role="tab" type="button" aria-selected={tab === t} className={`${tab === t ? "btn-primary" : "btn-ghost"} btn-sm`} onClick={() => setTab(t)}>{t}</button>)}
      </div>
      {tab === "Trace" && (result ? <TraceTimeline result={result} /> : <p className="card p-5 muted">No trace for {incidentId} yet. Select Run agents to see each agent, its evidence and its timing.</p>)}
      {tab === "Memory" && <MemoryPanel />}
      {tab === "Shipment" && <ShipmentList incidentId={incidentId} />}
    </aside>
  );
}

function MemoryPanel() {
  const { state, can, mask, addMemory, clearSession } = useStore();
  const [text, setText] = useState("");
  const [withEffect, setWithEffect] = useState(false);
  const [pct, setPct] = useState(15);
  const [item, setItem] = useState<ItemId>("ORS");
  const [site, setSite] = useState("SUN-DEP");
  const ok = can("run");
  const valid = text.trim().length >= 5 && (!withEffect || (pct > 0 && pct <= 100));
  return (
    <div className="space-y-3">
      <RoleNotice need="run" />
      <section className="card space-y-2 p-4 text-sm">
        <h3 className="font-semibold">Session memory</h3>
        <p className="muted">Active incident: {state.session.activeIncidentId ?? "none"}</p>
        <ul className="space-y-1">{state.session.turns.slice(-6).map((t) => <li key={t.id} className="break-words"><strong>{t.who === "user" ? "You" : "Agents"}</strong> <span className="text-xs text-slate-600">{fmtTime(t.at)}</span><br />{mask(t.text)}</li>)}</ul>
        {!state.session.turns.length && <p className="muted">No turns yet. Runs add to this list.</p>}
        <button type="button" className="btn-secondary btn-sm" disabled={!state.session.turns.length} onClick={clearSession}>Clear</button>
      </section>
      <section className="card space-y-3 p-4 text-sm">
        <h3 className="font-semibold">Episodic memory</h3>
        <ul className="space-y-3">{state.memories.map((m) => <MemoryRow key={m.id} m={m} />)}</ul>
        {!state.memories.length && <p className="muted">Nothing remembered yet.</p>}
        <form className="space-y-2 border-t border-slate-200 pt-3" onSubmit={(e) => { e.preventDefault(); if (!valid) return; addMemory({ text: text.trim(), pinned: withEffect, effect: withEffect ? { type: "reserve", pct, item, siteId: site } : undefined }); setText(""); setWithEffect(false); }}>
          <label className="label" htmlFor="mem-new">New memory</label>
          <textarea id="mem-new" className="input" maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
          <label className="flex items-center gap-2"><input type="checkbox" checked={withEffect} onChange={(e) => setWithEffect(e.target.checked)} /> Add a reserve effect (pinned)</label>
          {withEffect && <div className="grid grid-cols-3 gap-2">
            <input aria-label="Reserve percent" type="number" min={1} max={100} className="input" value={pct || ""} onChange={(e) => setPct(Number(e.target.value))} />
            <select aria-label="Reserved item" className="input" value={item} onChange={(e) => setItem(e.target.value as ItemId)}>{Object.values(ITEMS).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
            <select aria-label="Reserve site" className="input" value={site} onChange={(e) => setSite(e.target.value)}>{state.sites.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select>
          </div>}
          <button type="submit" className="btn-primary btn-sm" disabled={!ok || !valid}>Add memory</button>
          {!valid && <p className="text-xs text-slate-600">Write at least 5 characters.</p>}
        </form>
      </section>
    </div>
  );
}

function MemoryRow({ m }: { m: Memory }) {
  const { can, mask, updateMemory, deleteMemory } = useStore();
  const [draft, setDraft] = useState<string | null>(null);
  const ok = can("run");
  return (
    <li className="space-y-1">
      {draft === null ? <p className="break-words">{mask(m.text)}</p> : <textarea aria-label={`Edit ${m.id}`} className="input" maxLength={300} value={draft} onChange={(e) => setDraft(e.target.value)} />}
      {m.effect && <p className="rounded bg-river-50 px-2 py-1 text-xs text-river-900">Effect: reserve {m.effect.pct}% {m.effect.item} at {m.effect.siteId}{m.pinned ? "" : " (applies when pinned)"}</p>}
      <div className="flex flex-wrap items-center gap-1">
        <span className="text-xs text-slate-600">{m.id}{m.pinned ? " · Pinned" : ""}</span>
        <button type="button" className="btn-ghost btn-sm ml-auto" disabled={!ok} onClick={() => updateMemory(m.id, { pinned: !m.pinned })}>{m.pinned ? <PinOff size={14} aria-hidden /> : <Pin size={14} aria-hidden />}{m.pinned ? "Unpin" : "Pin"}</button>
        {draft === null ? <button type="button" className="btn-ghost btn-sm" disabled={!ok} onClick={() => setDraft(m.text)}>Edit</button>
          : <button type="button" className="btn-secondary btn-sm" disabled={!ok || draft.trim().length < 5} onClick={() => { updateMemory(m.id, { text: draft.trim() }); setDraft(null); }}>Save</button>}
        <button type="button" className="btn-ghost btn-sm" aria-label={`Delete ${m.id}`} disabled={!ok} onClick={() => deleteMemory(m.id)}><Trash2 size={14} aria-hidden /></button>
      </div>
    </li>
  );
}
