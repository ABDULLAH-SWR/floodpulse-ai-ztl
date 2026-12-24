"use client";
import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ApprovalQueue } from "@/components/ui/ApprovalQueue";
import { Badge } from "@/components/ui/Badges";
import { ResultSummary } from "@/components/ui/ResultSummary";
import { ITEMS, daysOfCover, safetyFloor } from "@/lib/ai/engine";
import { fmtDate, num } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { RunResponse } from "@/types/domain";
import { RoleNotice } from "./shared";

export function ClinicStock() {
  const { state, can, hydrated, createRebalance, runAgents } = useStore();
  const [busy, setBusy] = useState("");
  const [found, setFound] = useState<{ id: string; r: RunResponse } | null>(null);
  const clinics = state.sites.filter((s) => s.stock.some((l) => l.dailyUse > 0));
  const data = clinics.flatMap((s) => s.stock.filter((l) => l.dailyUse > 0).map((l) => ({ name: `${s.id} ${l.item}`, days: daysOfCover(l.qty, l.dailyUse) ?? 0 }))).sort((a, b) => a.days - b.days);
  const find = async (siteId: string, item: (typeof clinics)[number]["stock"][number]["item"]) => {
    setBusy(siteId + item); setFound(null);
    try {
      const inc = createRebalance(siteId, item);
      const out = await runAgents({ incidentId: inc.id, workflowId: "clinic-rebalance" });
      setFound({ id: inc.id, r: out.response });
    } finally { setBusy(""); }
  };
  const pending = found && state.approvals.some((a) => a.incidentId === found.id && a.status === "pending");
  return (
    <div className="space-y-4">
      <RoleNotice need="run" />
      {found && (
        <div className="space-y-3">
          <h2 className="h2">Donor search for {found.id}</h2>
          <ResultSummary result={found.r} />
          <div className="card p-4"><h3 className="font-semibold">Corridor options compared</h3>
            <ul className="mt-2 space-y-2 text-sm">{found.r.answer.corridorOptions.map((o) => <li key={o.corridorId + o.siteId} className="flex flex-wrap items-baseline gap-2"><Badge className={o.decision === "chosen" ? "border-river-600 bg-river-50 text-river-800" : undefined}>{o.decision === "chosen" ? "Chosen" : o.decision === "viable" ? "Viable" : "Rejected"}</Badge><span className="font-medium">{o.corridorId} from {o.siteId}, {o.transitH}h</span><span className="text-slate-600">{o.reason}</span></li>)}</ul>
            {!found.r.answer.corridorOptions.length && <p className="muted">No corridor reaches a donor above its safety floor.</p>}
          </div>
          {pending && <ApprovalQueue focusIncidentId={found.id} />}
        </div>
      )}
      <section className="card p-4">
        <h2 className="h2">Days of cover by clinic item</h2>
        <p className="muted">The dashed line marks the 7-day floor.</p>
        <div style={{ height: Math.max(200, data.length * 28 + 40) }} className="min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12 }} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 10 }} />
              <Tooltip />
              <ReferenceLine x={7} stroke="#334155" strokeDasharray="4 4" />
              <Bar dataKey="days" name="Days of cover" fill="#14666e" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
      <div className="grid gap-3 lg:grid-cols-2">
        {clinics.map((s) => (
          <section key={s.id} className="card min-w-0 p-4">
            <h3 className="font-semibold">{s.name} <span className="text-xs text-slate-600">{s.id}, {s.district}</span></h3>
            <div className="overflow-x-auto"><table className="w-full"><thead><tr className="border-b border-slate-200">{["Item", "Qty", "Daily use", "Days of cover", "7-day floor", "Expiry", "Cold chain", "Action"].map((h) => <th key={h} className="th whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{s.stock.map((l) => {
                const d = daysOfCover(l.qty, l.dailyUse);
                const short = d !== null && d < 3;
                return <tr key={l.item} className="border-b border-slate-100"><td className="td">{ITEMS[l.item].name}</td><td className="td tabular-nums">{num(l.qty)}</td><td className="td tabular-nums">{num(l.dailyUse)}</td>
                  <td className="td whitespace-nowrap tabular-nums">{d ?? "Not used daily"} {short && <Badge className="border-amber-400 bg-amber-50 text-amber-900">Shortage</Badge>}</td>
                  <td className="td tabular-nums">{num(safetyFloor(s, l.item))}</td><td className="td whitespace-nowrap">{fmtDate(l.expiry)}</td><td className="td">{ITEMS[l.item].coldChain ? "Yes" : "No"}</td>
                  <td className="td">{short ? <button type="button" className="btn-secondary btn-sm whitespace-nowrap" disabled={!hydrated || !!busy || !can("run")} onClick={() => find(s.id, l.item)}>{busy === s.id + l.item ? "Searching" : "Find a donor"}</button> : <span className="text-slate-600">Covered</span>}</td></tr>;
              })}</tbody></table></div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function Corridors() {
  const { state, can, hydrated, setCorridorStatus } = useStore();
  return (
    <div className="space-y-3">
      <RoleNotice need="approve" />
      <div className="card overflow-x-auto"><table className="w-full"><thead><tr className="border-b border-slate-200">{["Corridor", "Mode", "Status", "Transit", "Reliability", "Status age", "Note", "Shipments", "Action"].map((h) => <th key={h} className="th whitespace-nowrap">{h}</th>)}</tr></thead>
        <tbody>{state.corridors.map((c) => {
          const sh = state.shipments.filter((s) => s.corridorId === c.id && s.timeline.length < 4);
          return <tr key={c.id} className="border-b border-slate-100"><td className="td whitespace-nowrap"><strong>{c.id}</strong><br />{c.name}</td><td className="td whitespace-nowrap">{c.mode}</td>
            <td className="td"><Badge className={c.status === "degraded" ? "border-amber-400 bg-amber-50 text-amber-900" : c.status === "closed" ? "border-slate-800 bg-slate-800 text-white" : "border-river-300 bg-river-50 text-river-800"}>{c.status === "open" ? "Open" : c.status === "closed" ? "Closed" : "Degraded"}</Badge></td>
            <td className="td tabular-nums">{c.transitH}h</td><td className="td tabular-nums">{Math.round(c.reliability * 100)}%</td>
            <td className="td whitespace-nowrap">{c.statusAgeH}h{c.statusAgeH > 6 && <Badge className="ml-1 border-amber-400 bg-amber-50 text-amber-900">Stale</Badge>}</td>
            <td className="td min-w-48">{c.note}</td><td className="td">{sh.map((s) => s.id).join(", ") || "None"}</td>
            <td className="td"><button type="button" className="btn-secondary btn-sm whitespace-nowrap" disabled={!hydrated || !can("approve")} onClick={() => setCorridorStatus(c.id, c.status === "closed" ? "open" : "closed")}>{c.status === "closed" ? "Reopen" : "Close"}</button></td></tr>;
        })}</tbody></table></div>
    </div>
  );
}
