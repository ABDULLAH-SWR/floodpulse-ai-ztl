"use client";
import { Check, Circle } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/Badges";
import { itemInText } from "@/lib/ai/engine";
import { bdt, fmtTime, num } from "@/lib/format";
import { useStore } from "@/lib/store";
import { SHIPMENT_STEPS, type Shipment } from "@/types/domain";
import { RoleNotice } from "./shared";

export function ShipmentCard({ s }: { s: Shipment }) {
  const { state, can, hydrated, advanceShipment, rerouteShipment } = useStore();
  const [busy, setBusy] = useState(false);
  const next = SHIPMENT_STEPS[s.timeline.length];
  const corridor = state.corridors.find((c) => c.id === s.corridorId);
  const closed = corridor?.status === "closed" || (!s.corridorId && !!next);
  return (
    <article className="card min-w-0 space-y-3 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{s.id}</h3><Badge>{s.incidentId}</Badge>{closed && next && <Badge className="border-amber-400 bg-amber-50 text-amber-900">Route blocked, review</Badge>}</div>
      <p className="muted">To {s.destination}, {s.district} · {s.corridorId ?? "no corridor"}{corridor ? ` (${corridor.name}, ${corridor.status})` : ""} · {s.transitH}h · {bdt(s.valueBdt)}</p>
      <ul>{s.allocations.map((a) => <li key={a.siteId + a.item}>{num(a.qty)} {itemInText(a.item)} from {a.siteName}</li>)}</ul>
      <p className="text-slate-600">Approved by {s.approvedBy}</p>
      {s.note && <p className="text-slate-700">{s.note}</p>}
      <ol className="space-y-1" aria-label="Shipment timeline">
        {SHIPMENT_STEPS.map((step, i) => {
          const t = s.timeline[i];
          return <li key={step} className={`flex items-center gap-2 ${t ? "text-slate-900" : "text-slate-500"}`}>{t ? <Check size={14} className="text-river-600" aria-hidden /> : <Circle size={14} aria-hidden />}<span>{step}</span><span className="ml-auto text-xs">{t ? fmtTime(t.at) : "Pending"}</span></li>;
        })}
      </ol>
      <div className="flex flex-wrap gap-2">
        {next ? <button type="button" className="btn-primary btn-sm" disabled={!hydrated || !can("run") || (next === "In transit" && closed)} onClick={() => advanceShipment(s.id)}>Advance to {next}</button> : <p className="text-river-800">Delivery complete.</p>}
        {closed && next && <button type="button" className="btn-secondary btn-sm" disabled={!hydrated || busy || !can("run")} onClick={async () => { setBusy(true); try { await rerouteShipment(s.id); } finally { setBusy(false); } }}>{busy ? "Rerouting" : "Reroute"}</button>}
      </div>
      {next && <RoleNotice need="run" />}
    </article>
  );
}

export function ShipmentList({ incidentId }: { incidentId?: string }) {
  const { state } = useStore();
  const list = state.shipments.filter((s) => !incidentId || s.incidentId === incidentId);
  if (!list.length) return <p className="card p-5 muted">No shipment yet. One is created when a run clears every gate or an admin approves it.</p>;
  return <div className={incidentId ? "space-y-3" : "grid gap-3 md:grid-cols-2 xl:grid-cols-3"}>{list.map((s) => <ShipmentCard key={s.id} s={s} />)}</div>;
}
