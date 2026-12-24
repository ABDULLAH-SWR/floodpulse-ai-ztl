"use client";
import { Compass, Eye, EyeOff, RotateCcw, Waves } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { ROUTES } from "@/lib/routes";
import { PERSONAS } from "@/lib/seed";
import type { Role } from "@/types/domain";
import { EngineBadge } from "./ui/Badges";
import { Drawer } from "./ui/Overlay";

const MAIN = ["/app", "/admin", "/data", "/audit", "/security"];
export function Navbar() {
  const { state, setRole, setPiiMask, reset } = useStore();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const locked = state.role === "auditor";
  const masked = state.piiMask || locked;
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip to content</a>
      <div className="mx-auto flex max-w-[96rem] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-river-800"><Waves size={22} aria-hidden /> FloodPulse AI</Link>
        <nav aria-label="Main" className="ml-2 hidden items-center gap-1 xl:flex">
          {ROUTES.filter((r) => MAIN.includes(r.href)).map((r) => <Link key={r.href} href={r.href} aria-current={path === r.href ? "page" : undefined} className={`rounded-md px-2.5 py-1.5 text-sm ${path === r.href ? "bg-river-50 font-medium text-river-800" : "text-slate-700 hover:bg-slate-100"}`}>{r.name}</Link>)}
        </nav>
        <button type="button" onClick={() => setOpen(true)} className="btn-primary btn-sm ml-auto sm:order-last sm:ml-0"><Compass size={14} aria-hidden /> Judge Quick-Nav</button>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <span className="hidden md:inline-flex"><EngineBadge engine={state.lastEngine} /></span>
          <label className="sr-only" htmlFor="role">Role</label>
          <select id="role" data-testid="role" value={state.role} onChange={(e) => setRole(e.target.value as Role)} className="min-h-8 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs sm:w-56 sm:flex-none">
            {PERSONAS.map((p) => <option key={p.role} value={p.role}>{p.title}: {p.name}</option>)}
          </select>
          <button type="button" aria-pressed={masked} disabled={locked} onClick={() => setPiiMask(!state.piiMask)} title={locked ? "Always masked for auditors" : "Changes the screen only. Model calls are always redacted."} className="btn-secondary btn-sm shrink-0">
            {masked ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />} PII {masked ? "masked" : "shown"}
          </button>
          <button type="button" onClick={reset} aria-label="Reset demo data" title="Reset demo data" className="btn-secondary btn-sm shrink-0"><RotateCcw size={14} aria-hidden /> Reset</button>
        </div>
      </div>
      <Drawer open={open} onClose={() => setOpen(false)} title="Judge Quick-Nav">
        <p className="muted mb-3">All 13 routes, with what to check on each.</p>
        <ul className="space-y-1">{ROUTES.map((r) => <li key={r.href}><Link href={r.href} onClick={() => setOpen(false)} className={`block rounded-lg px-3 py-2 hover:bg-slate-100 ${path === r.href ? "bg-river-50" : ""}`}><span className="text-sm font-medium text-river-800">{r.name} <span className="font-mono text-xs text-slate-600">{r.href}</span></span><span className="block text-sm text-slate-600">{r.check}</span></Link></li>)}</ul>
      </Drawer>
    </header>
  );
}
