import type { Corridor, Incident, ItemId, KbDoc, Memory, RunRequest, Settings, Site, WorkflowId } from "@/types/domain";
import { DEFAULT_SETTINGS, ITEMS } from "./engine";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const s = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const arr = (v: unknown, max: number) => (Array.isArray(v) ? v.filter(isObj).slice(0, max) : []);
const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);
const WORKFLOWS: WorkflowId[] = ["report-to-dispatch", "clinic-rebalance", "verify-quarantine"];

function incident(o: Obj): Incident {
  const i = isObj(o.inputs) ? o.inputs : null;
  const c = isObj(o.contact) ? o.contact : null;
  const at = s(o.reportedAt, 40);
  return {
    id: s(o.id, 40) || "AD-HOC", title: s(o.title), upazila: s(o.upazila, 80) || "Unspecified", district: s(o.district, 80) || "Unspecified", node: s(o.node, 80),
    destSiteId: s(o.destSiteId, 40) || undefined, text: s(o.text, 4000),
    needs: arr(o.needs, 12).filter((x) => isItem(x.item)).map((x) => ({ item: x.item as ItemId, qty: Math.floor(n(x.qty, 0, 1e6, 0)) })).filter((x) => x.qty > 0),
    headcount: n(o.headcount, 0, 1e7, 0),
    inputs: i ? { medical: n(i.medical, 0, 100, 40), exposure: n(i.exposure, 0, 100, 40), access: n(i.access, 0, 100, 40), vulnerability: n(i.vulnerability, 0, 100, 40) } : undefined,
    status: (s(o.status, 30) || "new") as Incident["status"], verification: o.verification === "verified" ? "verified" : "unverified",
    signals: Array.isArray(o.signals) ? [...new Set(o.signals.map((x) => s(x, 120)).filter(Boolean))].slice(0, 8) : [],
    reportedAt: Number.isNaN(Date.parse(at)) ? new Date().toISOString() : at,
    contact: c ? { name: s(c.name, 80), phone: s(c.phone, 30) } : undefined,
  };
}

export function parseRunRequest(body: unknown): { ok: true; req: RunRequest } | { ok: false; error: string } {
  if (!isObj(body) || !isObj(body.input)) return { ok: false, error: "Body must be JSON with an `input` object." };
  const { input } = body;
  if (typeof input.text !== "string") return { ok: false, error: "`input.text` must be a string." };
  if (input.text.length > 4000) return { ok: false, error: "`input.text` must be 4,000 characters or fewer." };
  const ctx = isObj(input.context) ? input.context : {};
  if (!input.text.trim() && !isObj(ctx.incident)) return { ok: false, error: "Provide `input.text` or `input.context.incident`." };
  const wf = input.workflowId ?? "report-to-dispatch";
  if (!WORKFLOWS.includes(wf as WorkflowId)) return { ok: false, error: `\`input.workflowId\` must be one of ${WORKFLOWS.join(", ")}.` };
  if (body.kbDocs !== undefined && !Array.isArray(body.kbDocs)) return { ok: false, error: "`kbDocs` must be an array." };
  if (Array.isArray(body.kbDocs) && body.kbDocs.length > 40) return { ok: false, error: "`kbDocs` must hold 40 documents or fewer." };

  const kbDocs: KbDoc[] = arr(body.kbDocs, 40).filter((d) => d.id && d.body).map((d) => ({
    id: s(d.id, 40), title: s(d.title, 200), body: s(d.body, 4000), version: n(d.version, 1, 9999, 1), owner: s(d.owner, 120),
    tags: Array.isArray(d.tags) ? d.tags.map((x) => s(x, 40)).slice(0, 12) : [], effectiveDate: s(d.effectiveDate, 40),
  }));
  const sites: Site[] = arr(ctx.sites, 50).map((x) => ({
    id: s(x.id, 40), name: s(x.name, 120), kind: s(x.kind, 20) as Site["kind"], district: s(x.district, 80), node: s(x.node, 80), staffed: x.staffed !== false,
    stock: arr(x.stock, 20).filter((l) => isItem(l.item)).map((l) => ({ item: l.item as ItemId, qty: n(l.qty, 0, 1e7, 0), dailyUse: n(l.dailyUse, 0, 1e5, 0), expiry: s(l.expiry, 40) })),
  }));
  const corridors: Corridor[] = arr(ctx.corridors, 60).map((x) => ({
    id: s(x.id, 40), name: s(x.name, 160), from: s(x.from, 80), to: s(x.to, 80), mode: s(x.mode, 20) as Corridor["mode"],
    // An unknown status is treated as closed: never route on missing data.
    status: x.status === "open" || x.status === "degraded" ? x.status : "closed",
    transitH: n(x.transitH, 0, 500, 500), reliability: n(x.reliability, 0, 1, 0.5), statusAgeH: n(x.statusAgeH, 0, 1000, 24), note: s(x.note, 200),
  }));
  const pinnedMemory: Memory[] = arr(body.pinnedMemory, 20).map((m) => {
    const e = isObj(m.effect) ? m.effect : null;
    return { id: s(m.id, 40), text: s(m.text, 600), pinned: m.pinned !== false, createdAt: s(m.createdAt, 40),
      effect: e && e.type === "reserve" && isItem(e.item) ? { type: "reserve", pct: n(e.pct, 0, 100, 0), item: e.item, siteId: s(e.siteId, 40) } : undefined };
  });
  const st = isObj(body.settings) ? body.settings : {};
  const ag = isObj(st.agents) ? st.agents : {};
  const D = DEFAULT_SETTINGS;
  const settings: Settings = {
    confidenceThreshold: n(st.confidenceThreshold, 0.5, 0.99, D.confidenceThreshold), valueLimitBdt: n(st.valueLimitBdt, 0, 250000, D.valueLimitBdt),
    coldMaxHours: n(st.coldMaxHours, 1, 6, D.coldMaxHours), severityGate: n(st.severityGate, 40, 85, D.severityGate),
    agents: { triage: ag.triage !== false, stock: ag.stock !== false, dispatch: ag.dispatch !== false },
    residency: s(st.residency, 60) || D.residency, retentionDays: n(st.retentionDays, 1, 3650, D.retentionDays), zeroTraining: st.zeroTraining !== false,
  };
  return { ok: true, req: { input: { text: input.text, workflowId: wf as WorkflowId, context: {
    incident: isObj(ctx.incident) ? incident(ctx.incident) : null, sites, corridors, recentIncidents: arr(ctx.recentIncidents, 60).map(incident) } },
    kbDocs, pinnedMemory, settings } };
}
