"use client";
import type { EngineMode, IncidentStatus, Priority } from "@/types/domain";
import { Bot, CircleAlert, CircleCheck, Cpu, OctagonX, Radio } from "lucide-react";
import type { ReactNode } from "react";

const base = "inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium";
export function Badge({ children, className = "border-slate-300 bg-slate-50 text-slate-700" }: { children: ReactNode; className?: string }) {
  return <span className={`${base} ${className}`}>{children}</span>;
}
const P: Record<Priority, [string, string]> = {
  P1: ["border-red-700 bg-red-700 text-white", "Critical"], P2: ["border-river-700 bg-river-700 text-white", "High"],
  P3: ["border-river-300 bg-river-50 text-river-800", "Medium"], P4: ["border-slate-300 bg-slate-50 text-slate-700", "Low"],
};
export function PriorityBadge({ priority, score }: { priority: Priority; score?: number }) {
  return <Badge className={P[priority][0]}>{priority} {P[priority][1]}{score !== undefined && ` · ${score}`}</Badge>;
}
export function EngineBadge({ engine }: { engine: EngineMode | null }) {
  if (!engine) return <Badge><Radio size={12} aria-hidden /> No run yet</Badge>;
  return engine === "live"
    ? <Badge className="border-river-300 bg-river-50 text-river-800"><Bot size={12} aria-hidden /> Live Model (gemini-3.8-flash)</Badge>
    : <Badge className="border-slate-400 bg-slate-100 text-slate-800"><Cpu size={12} aria-hidden /> Fallback Mode</Badge>;
}
const V: Record<string, [string, string, typeof CircleCheck]> = {
  pass: ["border-river-300 bg-river-50 text-river-800", "Pass", CircleCheck], approved: ["border-river-300 bg-river-50 text-river-800", "Approved", CircleCheck],
  review: ["border-amber-400 bg-amber-50 text-amber-900", "Review", CircleAlert], blocked: ["border-slate-800 bg-slate-800 text-white", "Blocked", OctagonX],
  rejected: ["border-slate-500 bg-slate-100 text-slate-800", "Rejected", OctagonX], skipped: ["border-slate-300 bg-slate-50 text-slate-600", "Skipped", CircleAlert],
  info: ["border-slate-300 bg-slate-50 text-slate-700", "Info", CircleCheck],
};
export function VerdictBadge({ verdict }: { verdict: string }) {
  const [c, l, Icon] = V[verdict] ?? V.info;
  return <Badge className={c}><Icon size={12} aria-hidden /> {l}</Badge>;
}
export function SourceTag({ source }: { source: "Rule" | "Model" }) {
  return <Badge className={source === "Model" ? "border-river-600 bg-white text-river-700" : "border-slate-300 bg-white text-slate-600"}>{source === "Model" ? <Bot size={12} aria-hidden /> : <Cpu size={12} aria-hidden />} {source}</Badge>;
}
const S: Record<IncidentStatus, [string, string]> = {
  new: ["border-slate-300 bg-white text-slate-700", "New"], awaiting_approval: ["border-amber-400 bg-amber-50 text-amber-900", "Awaiting approval"],
  dispatched: ["border-river-300 bg-river-50 text-river-800", "Dispatched"], delivered: ["border-river-600 bg-river-600 text-white", "Delivered"],
  quarantined: ["border-slate-800 bg-slate-800 text-white", "Quarantined"], merged: ["border-slate-300 bg-slate-100 text-slate-700", "Merged"], rejected: ["border-slate-400 bg-slate-100 text-slate-800", "Rejected"],
};
export function StatusBadge({ status }: { status: IncidentStatus }) { return <Badge className={S[status][0]}>{S[status][1]}</Badge>; }
