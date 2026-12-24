"use client";
import { ArrowRight, ClipboardList, RefreshCw, ShieldAlert, Truck } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { EngineBadge, PriorityBadge, StatusBadge } from "@/components/ui/Badges";
import { priorityOf } from "@/lib/ai/engine";
import { ROUTES } from "@/lib/routes";
import { LOCATIONS, OUTCOMES } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Incident, Priority } from "@/types/domain";

const COLOR: Record<Priority, string> = { P1: "#b91c1c", P2: "#0f525a", P3: "#3e9aa1", P4: "#94a3b8" };
const PRIORITIES: Priority[] = ["P1", "P2", "P3", "P4"];
const WORKFLOWS = [
  { icon: ClipboardList, title: "Report to dispatch", text: "A field report is scored, checked against stock and SOPs, routed, gated and tracked to delivery.", href: "/app", cta: "Open the workspace" },
  { icon: Truck, title: "Clinic rebalance and reroute", text: "Find a donor above its safety floor, compare corridors, apply the cold-chain limit and update both stock records.", href: "/demo-admin", cta: "Run the admin scenarios" },
  { icon: ShieldAlert, title: "Verify, quarantine and publish", text: "Suspicious requests are held for a person to release, merge or reject. The ledger carries no citizen data.", href: "/demo-user", cta: "Run the field scenarios" },
];
const score = (i: Incident) => i.severity ?? 0;
const open = (i: Incident) => !["dispatched", "delivered", "rejected", "merged"].includes(i.status);

function FloodMap({ incidents }: { incidents: Incident[] }) {
  const [sel, setSel] = useState("Tahirpur");
  const places = LOCATIONS.map((l) => {
    const here = incidents.filter((i) => i.upazila === l.upazila && open(i)).sort((a, b) => score(b) - score(a));
    return { ...l, here, top: here[0] ? priorityOf(score(here[0])) : null };
  });
  const current = places.find((p) => p.upazila === sel) ?? places[0];
  return (
    <section className="card p-4 sm:p-6" aria-labelledby="map-title">
      <h2 id="map-title" className="h2">District flood map</h2>
      <p className="muted">Stylised outline, not to scale. Select a pin to see the incidents there.</p>
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="min-w-0">
          <svg viewBox="0 0 100 100" className="mx-auto w-full max-w-lg" role="group" aria-label="Map of Bangladesh with incident pins">
            <path d="M27 3 L36 8 L40 18 L52 22 L70 18 L90 19 L94 27 L84 37 L76 42 L74 52 L82 58 L87 72 L92 94 L85 90 L78 71 L70 68 L66 80 L56 83 L48 80 L40 85 L28 84 L24 72 L19 62 L22 52 L12 44 L18 34 L24 30 L22 20 L17 12 Z" fill="#eef8f8" stroke="#72bcc0" strokeWidth="0.8" />
            <g fill="none" stroke="#3e9aa1" strokeWidth="1.1" strokeLinecap="round" opacity="0.7">
              <path d="M35 8 C33 22 40 34 38 48 C37 57 42 64 52 70 C58 74 60 78 60 82" />
              <path d="M16 45 C26 52 36 58 52 70" />
              <path d="M88 24 C74 28 68 40 66 52 C65 62 62 68 58 73" />
            </g>
            {places.map((p) => (
              <g key={p.upazila} role="button" tabIndex={0} aria-pressed={p.upazila === sel} className="cursor-pointer"
                aria-label={`${p.upazila}, ${p.district}: ${p.top ? `highest priority ${p.top}` : "no open incident"}`}
                onClick={() => setSel(p.upazila)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(p.upazila); } }}>
                <circle cx={p.x} cy={p.y} r={p.upazila === sel ? 3.8 : 2.9} fill={p.top ? COLOR[p.top] : "#ffffff"} stroke={p.upazila === sel ? "#0f172a" : "#ffffff"} strokeWidth="0.8" />
                <text x={p.x} y={p.y + 0.8} textAnchor="middle" fontSize="2.2" fontWeight="700" fill={p.top === "P4" || !p.top ? "#0f172a" : "#ffffff"}>{p.top ? p.top.slice(1) : "0"}</text>
              </g>
            ))}
          </svg>
          <ul className="mt-3 flex flex-wrap gap-3 text-xs text-slate-700" aria-label="Legend">
            {PRIORITIES.map((p) => <li key={p} className="flex items-center gap-1"><span className="size-3 rounded-full" style={{ background: COLOR[p] }} aria-hidden /> {p} (pin shows {p.slice(1)})</li>)}
          </ul>
        </div>
        <div className="min-w-0" aria-live="polite">
          <h3 className="font-semibold">{current.upazila}, {current.district}</h3>
          {current.here.length === 0 && <p className="muted mt-2">No open incident here.</p>}
          <ul className="mt-3 divide-y divide-slate-200">
            {current.here.map((i) => (
              <li key={i.id} className="py-3">
                <p className="text-sm font-medium">{i.id}: {i.title}</p>
                <p className="mt-2 flex flex-wrap gap-2"><PriorityBadge priority={priorityOf(score(i))} score={score(i)} /><StatusBadge status={i.status} /></p>
              </li>
            ))}
          </ul>
          <Link href="/app" className="btn-secondary mt-3">Open in workspace <ArrowRight size={16} aria-hidden /></Link>
          <div className="mt-4 flex flex-wrap gap-1" aria-label="Places">
            {places.map((p) => <button key={p.upazila} type="button" aria-pressed={p.upazila === sel} onClick={() => setSel(p.upazila)} className={`btn-sm rounded-md border ${p.upazila === sel ? "border-river-700 bg-river-700 text-white" : "border-slate-300 bg-white text-slate-700"}`}>{p.upazila}</button>)}
          </div>
        </div>
      </div>
    </section>
  );
}

interface Health { ok: boolean; version: string; geminiConfigured: boolean }
function HealthCard() {
  const { state } = useStore();
  const [health, setHealth] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => fetch("/api/health", { cache: "no-store" })
    .then((r) => { if (!r.ok) throw new Error("health"); return r.json() as Promise<Health>; })
    .then((h) => { setHealth(h); setFailed(false); })
    .catch(() => setFailed(true)), []);
  useEffect(() => { void load(); }, [load]);
  return (
    <section className="card p-4 sm:p-6" aria-labelledby="health-title">
      <h2 id="health-title" className="h2">System health</h2>
      {failed ? (
        <div role="alert" className="mt-3">
          <p className="text-sm">The health check could not be reached.</p>
          <button type="button" className="btn-secondary mt-2" onClick={() => { setFailed(false); void load(); }}><RefreshCw size={16} aria-hidden /> Retry</button>
        </div>
      ) : (
        <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-slate-600">API</dt><dd>{health ? (health.ok ? "OK" : "Not OK") : "Checking"}</dd>
          <dt className="text-slate-600">Version</dt><dd>{health?.version ?? "Checking"}</dd>
          <dt className="text-slate-600">Model key</dt><dd>{health ? (health.geminiConfigured ? "Configured" : "Not configured, fallback answers") : "Checking"}</dd>
          <dt className="text-slate-600">Last engine</dt><dd><EngineBadge engine={state.lastEngine} /></dd>
        </dl>
      )}
    </section>
  );
}

export function Home() {
  const { state } = useStore();
  const scored = state.incidents.filter(open);
  const kpis = [
    { label: "Open incidents", value: scored.length },
    { label: "P1 incidents", value: scored.filter((i) => priorityOf(score(i)) === "P1").length },
    { label: "Pending approvals", value: state.approvals.filter((a) => a.status === "pending").length },
    { label: "Shipments moving", value: state.shipments.filter((s) => s.timeline[s.timeline.length - 1]?.step !== "Delivered").length },
    { label: "Quarantined", value: state.incidents.filter((i) => i.status === "quarantined").length },
  ];
  const byPriority = PRIORITIES.map((p) => ({ priority: p, incidents: scored.filter((i) => priorityOf(score(i)) === p).length }));
  const first = state.trend[0], last = state.trend[state.trend.length - 1];
  return (
    <div className="page space-y-8">
      <header className="max-w-3xl">
        <h1 className="h1">FloodPulse AI turns scattered flood distress reports into verified, policy-checked, human-approved medical dispatches that anyone can audit.</h1>
        <p className="muted mt-3">A demonstration for monsoon flood response in Bangladesh. All people and data are fictional.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/demo-user" className="btn-primary">Run the guided demo <ArrowRight size={16} aria-hidden /></Link>
          <Link href="/app" className="btn-secondary">Open the workspace</Link>
        </div>
      </header>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Live status">
        {kpis.map((k) => <div key={k.label} className="card min-w-0 p-4"><dt className="text-sm text-slate-600">{k.label}</dt><dd className="mt-1 text-2xl font-semibold">{k.value}</dd></div>)}
      </dl>
      <FloodMap incidents={state.incidents} />
      <section aria-labelledby="wf-title">
        <h2 id="wf-title" className="h2">Three workflows</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {WORKFLOWS.map((w) => (
            <Link key={w.title} href={w.href} className="card min-w-0 p-5 hover:border-river-600">
              <w.icon className="text-river-700" size={22} aria-hidden />
              <h3 className="mt-3 font-semibold">{w.title}</h3>
              <p className="muted mt-1">{w.text}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-river-700">{w.cta} <ArrowRight size={14} aria-hidden /></span>
            </Link>
          ))}
        </div>
      </section>
      <section aria-labelledby="pilot-title">
        <h2 id="pilot-title" className="h2">Simulated pilot targets</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OUTCOMES.map((o) => <div key={o.label} className="card min-w-0 p-4"><dt className="text-sm text-slate-600">{o.label}</dt><dd className="mt-1 text-lg font-semibold">{o.before} &rarr; {o.after}</dd></div>)}
        </dl>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="card min-w-0 p-4 sm:p-6">
          <h2 className="h2">Open incidents by priority</h2>
          <div className="mt-3 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPriority} margin={{ bottom: 18, left: 0, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="priority" label={{ value: "Priority", position: "insideBottom", offset: -12 }} />
                <YAxis allowDecimals={false} label={{ value: "Incidents", angle: -90, position: "insideLeft" }} />
                <Tooltip />
                <Bar dataKey="incidents" isAnimationActive={false}>{byPriority.map((d) => <Cell key={d.priority} fill={COLOR[d.priority]} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="muted mt-2">{byPriority.map((d) => `${d.priority}: ${d.incidents}`).join(", ")}.</figcaption>
        </figure>
        <figure className="card min-w-0 p-4 sm:p-6">
          <h2 className="h2">Report-to-dispatch trend (simulated)</h2>
          <div className="mt-3 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={state.trend} margin={{ bottom: 18, left: 0, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="day" label={{ value: "Day", position: "insideBottom", offset: -12 }} />
                <YAxis label={{ value: "Hours", angle: -90, position: "insideLeft" }} />
                <Tooltip />
                <Line dataKey="hours" stroke="#0f525a" strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <figcaption className="muted mt-2">{first && last ? `Median hours went from ${first.hours} on ${first.day} to ${last.hours} on ${last.day}.` : "No trend data yet."}</figcaption>
        </figure>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card min-w-0 p-4 sm:p-6 lg:col-span-2" aria-labelledby="judge-title">
          <h2 id="judge-title" className="h2">Judge Directory</h2>
          <ul className="mt-2 divide-y divide-slate-200">
            {ROUTES.map((r) => (
              <li key={r.href} className="flex flex-col gap-1 py-2 sm:flex-row sm:gap-4">
                <Link href={r.href} className="shrink-0 text-sm font-medium text-river-700 underline sm:w-40">{r.name}</Link>
                <span className="muted min-w-0">{r.check}</span>
              </li>
            ))}
          </ul>
        </section>
        <div className="min-w-0"><HealthCard /></div>
      </div>
    </div>
  );
}
