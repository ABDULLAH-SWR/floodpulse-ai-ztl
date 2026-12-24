"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type {
  AgentId, AppState, Approval, AuditEntry, AuditVerdict, Automation, Contact, Corridor, Incident, ItemId, KbDoc, Memory, Need, Role, RunResponse,
  SessionTurn, Settings, Shipment, Site, StockEvidence, WorkflowId,
} from "@/types/domain";
import { SHIPMENT_STEPS } from "@/types/domain";
import { itemInText, ITEMS, runEngine } from "./ai/engine";
import { maskText, redactPii } from "./ai/pii";
import { GENESIS, seal, verifyChain, type ChainResult } from "./chain";
import { buildRequest, initialState } from "./initial";
import { LOCATIONS, PERSONAS } from "./seed";
import { num } from "./format";

const KEY = "floodpulse:v1";
export interface Toast { id: number; text: string; tone: "ok" | "warn" | "info" }
export interface NewReport { upazila: string; text: string; needs: Need[]; headcount: number; signals: string[]; contact?: Contact; title?: string }
export interface RunOptions { incidentId: string; workflowId?: WorkflowId; threshold?: number; text?: string }
export interface RunOutcome { response: RunResponse; approvalId: string | null; shipmentId: string | null }
type AuditInput = { action: string; target: string; district?: string; verdict?: AuditVerdict; detail: string; agent?: AgentId | null };
export type Permission = "report" | "run" | "approve" | "configure" | "editKb" | "purge" | "export";
export const PERMISSIONS: Record<Permission, Role[]> = {
  report: ["user", "admin"], run: ["user", "admin"], approve: ["admin"], configure: ["admin"], editKb: ["admin"], purge: ["admin"], export: ["admin", "auditor"],
};

interface Store {
  state: AppState; hydrated: boolean; toasts: Toast[];
  persona: (typeof PERSONAS)[number];
  can: (p: Permission) => boolean;
  toast: (text: string, tone?: Toast["tone"]) => void; dismissToast: (id: number) => void;
  setRole: (r: Role) => void; setPiiMask: (on: boolean) => void;
  /** Mask PII on screen according to the header toggle. */
  mask: (text: string, incident?: Incident) => string;
  createIncident: (r: NewReport) => Incident;
  createRebalance: (siteId: string, item: ItemId) => Incident;
  runAgents: (o: RunOptions) => Promise<RunOutcome>;
  approve: (approvalId: string, o?: { quantities?: number[]; reason?: string }) => string | null;
  reject: (approvalId: string, reason: string) => boolean;
  releaseQuarantine: (approvalId: string, reason?: string) => void;
  mergeQuarantine: (approvalId: string, reason?: string) => void;
  advanceShipment: (id: string) => void;
  setCorridorStatus: (id: string, status: Corridor["status"]) => { affected: string[] };
  rerouteShipment: (shipmentId: string) => Promise<RunResponse | null>;
  addMemory: (m: { text: string; pinned?: boolean; effect?: Memory["effect"] }) => void;
  updateMemory: (id: string, patch: Partial<Memory>) => void; deleteMemory: (id: string) => void;
  setActiveIncident: (id: string | null) => void; clearSession: () => void;
  updateSettings: (patch: Partial<Settings>) => void;
  updateAutomation: (id: string, patch: Partial<Automation>) => void; runAutomation: (id: string) => Promise<RunOutcome | null>;
  saveKbDoc: (d: Omit<KbDoc, "version"> & { version?: number }) => void; deleteKbDoc: (id: string) => void;
  logAudit: (a: AuditInput) => void; verify: () => Promise<ChainResult>;
  purge: () => void; reset: () => void;
}
const Ctx = createContext<Store | null>(null);
export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore must be used inside StoreProvider");
  return s;
}

const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();
const now = () => new Date().toISOString();
function load(): AppState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as AppState;
    return Array.isArray(v.incidents) && Array.isArray(v.audit) && Array.isArray(v.approvals) && v.settings?.agents ? { ...initialState(), ...v } : null;
  } catch { return null; }
}
const shift = (sites: Site[], siteId: string, item: ItemId, d: number) => sites.map((s) => {
  if (s.id !== siteId) return s;
  const has = s.stock.some((l) => l.item === item);
  return { ...s, stock: has ? s.stock.map((l) => (l.item === item ? { ...l, qty: Math.max(0, l.qty + d) } : l)) : [...s.stock, { item, qty: Math.max(0, d), dailyUse: 0, expiry: "2027-12-31" }] };
});
const qtyAt = (sites: Site[], id: string, item: ItemId) => sites.find((s) => s.id === id)?.stock.find((l) => l.item === item)?.qty ?? 0;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef(state);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const toastId = useRef(0);

  const update = useCallback((fn: (s: AppState) => AppState) => { ref.current = fn(ref.current); setState(ref.current); }, []);
  /** Serialised so two quick actions can never share a previous hash. */
  const append = useCallback((entries: AuditEntry[]) => {
    queue.current = queue.current.then(async () => {
      const base = ref.current.audit;
      const prev = base.length ? base[base.length - 1].hash ?? GENESIS : GENESIS;
      const sealed = await seal(entries.map((e) => ({ ...e, detail: redactPii(e.detail).text })), prev);
      update((s) => ({ ...s, audit: [...s.audit, ...sealed] }));
    }).catch(() => undefined);
  }, [update]);
  const sealSeed = useCallback(() => {
    queue.current = queue.current.then(async () => {
      if (ref.current.audit.length && !ref.current.audit[0].hash) { const audit = await seal(ref.current.audit, GENESIS); update((s) => ({ ...s, audit })); }
    }).catch(() => undefined);
  }, [update]);

  useEffect(() => {
    const saved = load();
    if (saved) update(() => saved);
    sealSeed();
    // One intentional extra render: storage can only be read after mount, or server and client HTML would differ.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHydrated(true);
  }, [update, sealSeed]);
  useEffect(() => {
    if (!hydrated) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked: keep working in memory */ }
  }, [state, hydrated]);

  const actions = useMemo(() => {
    const me = () => PERSONAS.find((p) => p.role === ref.current.role)!;
    const toast = (text: string, tone: Toast["tone"] = "ok") => {
      const id = ++toastId.current;
      setToasts((t) => [...t.slice(-3), { id, text, tone }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
    };
    const log = (a: AuditInput) => append([{ id: uid("AUD"), at: now(), actor: me().name, role: me().role, agent: a.agent ?? null, action: a.action, target: a.target, district: a.district ?? "All districts", verdict: a.verdict ?? "info", detail: a.detail }]);
    const turn = (who: SessionTurn["who"], text: string, incidentId?: string) =>
      update((s) => ({ ...s, session: { activeIncidentId: incidentId ?? s.session.activeIncidentId, turns: [...s.session.turns, { id: uid("T"), who, text: redactPii(text).text.slice(0, 400), at: now(), incidentId }].slice(-6) } }));
    const setIncident = (id: string, patch: Partial<Incident>) => update((s) => ({ ...s, incidents: s.incidents.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
    const guard = (p: Permission) => {
      if (PERMISSIONS[p].includes(ref.current.role)) return true;
      toast(`${me().title} cannot do this. Switch role in the header.`, "warn");
      return false;
    };

    const ship = (incident: Incident, r: RunResponse, approvedBy: string, quantities?: number[]): { shipment: Shipment; evidence: StockEvidence[] } => {
      const allocations = r.answer.allocations.map((a, i) => { const qty = Math.max(0, Math.min(a.maxQty, Math.floor(quantities?.[i] ?? a.qty))); return { ...a, qty, valueBdt: qty * ITEMS[a.item].unitCostBdt }; }).filter((a) => a.qty > 0);
      const evidence: StockEvidence[] = [];
      let sites = ref.current.sites;
      const move = (siteId: string, item: ItemId, d: number) => {
        const before = qtyAt(sites, siteId, item);
        sites = shift(sites, siteId, item, d);
        const seen = evidence.find((e) => e.siteId === siteId && e.item === item);
        if (seen) seen.after = qtyAt(sites, siteId, item); else evidence.push({ siteId, item, before, after: qtyAt(sites, siteId, item) });
      };
      allocations.forEach((a) => { move(a.siteId, a.item, -a.qty); if (incident.destSiteId) move(incident.destSiteId, a.item, a.qty); });
      const shipment: Shipment = { id: uid("SHP"), incidentId: incident.id, district: incident.district, destination: incident.upazila, allocations, corridorId: r.answer.corridorId,
        transitH: Math.max(0, ...allocations.map((a) => a.transitH)), valueBdt: allocations.reduce((v, a) => v + a.valueBdt, 0), approvedBy, timeline: [{ step: "Allocated", at: now() }] };
      update((s) => ({ ...s, sites, shipments: [shipment, ...s.shipments] }));
      setIncident(incident.id, { status: "dispatched" });
      return { shipment, evidence };
    };

    const call = async (incident: Incident, workflowId: WorkflowId, threshold?: number, text?: string): Promise<RunResponse> => {
      const s = ref.current;
      const req = buildRequest({ incident, workflowId, incidents: s.incidents, sites: s.sites, corridors: s.corridors, kbDocs: s.kbDocs, memories: s.memories, text,
        settings: threshold === undefined ? s.settings : { ...s.settings, confidenceThreshold: threshold } });
      try {
        const res = await fetch("/api/agents/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal: AbortSignal.timeout(28000) });
        if (!res.ok) throw new Error(String(res.status));
        return (await res.json()) as RunResponse;
      } catch { return runEngine(req, "Server not reachable. The rule engine ran in this browser"); }
    };

    const runAgents = async (o: RunOptions): Promise<RunOutcome> => {
      const incident = ref.current.incidents.find((i) => i.id === o.incidentId);
      if (!incident) throw new Error(`Unknown incident ${o.incidentId}`);
      const workflowId = o.workflowId ?? (incident.status === "quarantined" ? "verify-quarantine" : "report-to-dispatch");
      turn("user", o.text ?? `${incident.id}: ${incident.title}`, incident.id);
      const r = await call(incident, workflowId, o.threshold, o.text);
      const a = r.answer;
      update((s) => ({ ...s, lastEngine: r.engine }));
      append(r.auditEntries);
      turn("agent", a.rulePlan, incident.id);
      setIncident(incident.id, { severity: a.severity });
      let approvalId: string | null = null, shipmentId: string | null = null;
      const settled = ref.current.shipments.some((x) => x.incidentId === incident.id) || ["merged", "rejected"].includes(incident.status);
      if (!settled) {
        if (a.requiresApproval) {
          const old = ref.current.approvals.find((x) => x.incidentId === incident.id && x.status === "pending");
          const ap: Approval = { id: old?.id ?? uid("APR"), incidentId: incident.id, workflowId, title: incident.title, district: incident.district, status: "pending", createdAt: now(), result: r,
            kind: a.quarantined ? "quarantine" : workflowId === "clinic-rebalance" ? "rebalance" : "dispatch" };
          update((s) => ({ ...s, approvals: [ap, ...s.approvals.filter((x) => x.id !== ap.id)] }));
          setIncident(incident.id, { status: a.quarantined ? "quarantined" : "awaiting_approval" });
          approvalId = ap.id;
          toast(a.quarantined ? `${incident.id} quarantined for review` : `${incident.id} sent to the approval queue`, "warn");
        } else {
          update((s) => ({ ...s, approvals: s.approvals.filter((x) => !(x.incidentId === incident.id && x.status === "pending")) }));
          const { shipment } = ship(incident, r, "Auto-release");
          shipmentId = shipment.id;
          log({ action: "Shipment allocated", target: shipment.id, district: incident.district, agent: "dispatch", detail: `${a.rulePlan} Released for ${incident.id} because no gate fired.` });
          toast(`${incident.id} auto-released as ${shipment.id}`);
        }
      } else toast(`${incident.id} replanned. It already has a decision, so no stock moved.`, "info");
      return { response: r, approvalId, shipmentId };
    };

    const createRebalance = (siteId: string, item: ItemId): Incident => {
      const s = ref.current;
      const open = s.incidents.find((i) => i.destSiteId === siteId && i.needs.some((x) => x.item === item) && ["new", "awaiting_approval"].includes(i.status));
      if (open) return open;
      const site = s.sites.find((x) => x.id === siteId)!;
      const line = site.stock.find((l) => l.item === item)!;
      const loc = LOCATIONS.find((l) => l.node === site.node);
      const qty = Math.max(1, line.dailyUse * 21 - line.qty);
      const inc: Incident = { id: uid("REB"), title: `${ITEMS[item].name} rebalance for ${site.name}`, upazila: loc?.upazila ?? site.name, district: site.district, node: site.node, destSiteId: siteId,
        text: `${site.name} has ${num(line.qty)} ${itemInText(item)} left and uses ${line.dailyUse} a day. Needs ${num(qty)} to reach 21 days of cover.`, needs: [{ item, qty }], headcount: line.dailyUse * 7, status: "new",
        verification: "verified", signals: ["Clinic stock register", "Daily use record"], reportedAt: now() };
      update((x) => ({ ...x, incidents: [inc, ...x.incidents] }));
      return inc;
    };
    const decide = (id: string, patch: Partial<Approval>) => update((s) => ({ ...s, approvals: s.approvals.map((a) => (a.id === id ? { ...a, ...patch, decidedBy: me().name, decidedAt: now() } : a)) }));
    const pending = (id: string) => ref.current.approvals.find((a) => a.id === id && a.status === "pending");

    const rerouteShipment = async (shipmentId: string): Promise<RunResponse | null> => {
      const sh = ref.current.shipments.find((x) => x.id === shipmentId);
      const incident = sh && ref.current.incidents.find((i) => i.id === sh.incidentId);
      if (!sh || !incident) return null;
      const r = await call(incident, "report-to-dispatch");
      append(r.auditEntries);
      const next = r.answer.corridorOptions.filter((o) => o.decision !== "rejected" && sh.allocations.some((a) => a.siteId === o.siteId)).sort((a, b) => a.transitH - b.transitH)[0];
      const id = next?.corridorId ?? null;
      update((s) => ({ ...s, lastEngine: r.engine, shipments: s.shipments.map((x) => (x.id === shipmentId ? { ...x, corridorId: id, transitH: next?.transitH ?? x.transitH, note: id ? `Rerouted from ${sh.corridorId ?? "no corridor"} to ${id}` : "Held: no open corridor",
        allocations: id ? x.allocations.map((a) => (a.siteId === next.siteId ? { ...a, corridorIds: [...a.corridorIds.slice(0, -1), id], transitH: next.transitH } : a)) : x.allocations } : x)) }));
      log({ action: id ? "Shipment rerouted" : "Shipment held", target: shipmentId, district: sh.district, agent: "dispatch", verdict: id ? "pass" : "review", detail: id ? `${sh.corridorId ?? "No corridor"} replaced by ${id}, ${next.transitH}h.` : "No open corridor from the source site." });
      toast(id ? `${shipmentId} rerouted via ${id}` : `${shipmentId} held: no open corridor`, id ? "ok" : "warn");
      return r;
    };

    return {
      toast, logAudit: log, runAgents, createRebalance, rerouteShipment,
      dismissToast: (id: number) => setToasts((t) => t.filter((x) => x.id !== id)),
      setRole: (role: Role) => { update((s) => ({ ...s, role })); toast(`Viewing as ${me().name}, ${me().title}`, "info"); },
      setPiiMask: (piiMask: boolean) => { update((s) => ({ ...s, piiMask })); toast(piiMask ? "Personal data masked on screen" : "Personal data shown on screen. Model calls stay redacted.", "info"); },
      createIncident: (r: NewReport): Incident => {
        const loc = LOCATIONS.find((l) => l.upazila === r.upazila) ?? LOCATIONS[0];
        const inc: Incident = { id: uid("INC"), title: r.title?.trim() || `New report from ${loc.upazila}`, upazila: loc.upazila, district: loc.district, node: loc.node, text: r.text, needs: r.needs, headcount: r.headcount,
          status: "new", verification: r.signals.length > 1 ? "verified" : "unverified", signals: r.signals, reportedAt: now(), contact: r.contact };
        update((s) => ({ ...s, incidents: [inc, ...s.incidents] }));
        log({ action: "Report submitted", target: inc.id, district: inc.district, detail: `${r.needs.map((n) => `${num(n.qty)} ${itemInText(n.item)}`).join(", ") || "No items"} requested for ${loc.upazila}.` });
        return inc;
      },
      approve: (id: string, o: { quantities?: number[]; reason?: string } = {}): string | null => {
        const ap = pending(id);
        if (!ap || !guard("approve")) return null;
        const incident = ref.current.incidents.find((i) => i.id === ap.incidentId);
        if (!incident || !ap.result.answer.allocations.length) { toast("Nothing to release for this item. Re-run the agents first.", "warn"); return null; }
        const { shipment, evidence } = ship(incident, ap.result, me().name, o.quantities);
        const edited = !!o.quantities?.some((q, i) => q !== ap.result.answer.allocations[i]?.qty);
        decide(id, { status: "approved", evidence, reason: o.reason });
        log({ action: edited ? "Approval with edited quantity" : "Approval", target: ap.incidentId, district: ap.district, verdict: "approved",
          detail: `${shipment.allocations.map((a) => `${num(a.qty)} ${itemInText(a.item)} from ${a.siteId}`).join(" + ")} released as ${shipment.id}.${o.reason ? ` Reason: ${o.reason}` : ""}` });
        toast(`${ap.incidentId} approved. Shipment ${shipment.id} created.`);
        return shipment.id;
      },
      reject: (id: string, reason: string): boolean => {
        const ap = pending(id);
        if (!ap || !guard("approve")) return false;
        if (reason.trim().length < 5) { toast("Give a reason of at least 5 characters.", "warn"); return false; }
        decide(id, { status: "rejected", reason: reason.trim() });
        setIncident(ap.incidentId, { status: "rejected" });
        log({ action: "Rejection", target: ap.incidentId, district: ap.district, verdict: "rejected", detail: `Reason: ${reason.trim()}` });
        toast(`${ap.incidentId} rejected`, "info");
        return true;
      },
      releaseQuarantine: (id: string, reason?: string) => {
        const ap = pending(id);
        if (!ap || !guard("approve")) return;
        decide(id, { status: "released", reason });
        const inc = ref.current.incidents.find((i) => i.id === ap.incidentId);
        setIncident(ap.incidentId, { status: "new", verification: "verified", signals: [...new Set([...(inc?.signals ?? []), "Verified by operations admin"])] });
        log({ action: "Quarantine released", target: ap.incidentId, district: ap.district, verdict: "approved", detail: `Second signal recorded. No stock moved; the request can now be planned.${reason ? ` Reason: ${reason}` : ""}` });
        toast(`${ap.incidentId} released from quarantine`);
      },
      mergeQuarantine: (id: string, reason?: string) => {
        const ap = pending(id);
        if (!ap || !guard("approve")) return;
        const into = ap.result.answer.duplicateOf;
        if (!into) { toast("No original request was found to merge into.", "warn"); return; }
        decide(id, { status: "merged", reason });
        setIncident(ap.incidentId, { status: "merged", mergedInto: into });
        log({ action: "Duplicate merged", target: ap.incidentId, district: ap.district, verdict: "approved", detail: `Merged into ${into} at ${ap.result.answer.overlapPct}% overlap. No extra stock released.${reason ? ` Reason: ${reason}` : ""}` });
        toast(`${ap.incidentId} merged into ${into}`);
      },
      advanceShipment: (id: string) => {
        const sh = ref.current.shipments.find((x) => x.id === id);
        if (!sh || !guard("run")) return;
        const step = SHIPMENT_STEPS[sh.timeline.length];
        if (!step) return;
        if (step === "In transit" && ref.current.corridors.find((c) => c.id === sh.corridorId)?.status === "closed") { toast(`${sh.corridorId} is closed. Reroute ${id} first.`, "warn"); return; }
        update((s) => ({ ...s, shipments: s.shipments.map((x) => (x.id === id ? { ...x, timeline: [...x.timeline, { step, at: now() }] } : x)) }));
        if (step === "Delivered") setIncident(sh.incidentId, { status: "delivered" });
        log({ action: `Shipment ${step.toLowerCase()}`, target: id, district: sh.district, detail: `${sh.incidentId} shipment is now: ${step}.` });
        toast(`${id}: ${step}`);
      },
      setCorridorStatus: (id: string, status: Corridor["status"]) => {
        const affected = ref.current.shipments.filter((x) => x.corridorId === id && x.timeline.length < 4).map((x) => x.id);
        if (!guard("approve")) return { affected: [] };
        update((s) => ({ ...s, corridors: s.corridors.map((c) => (c.id === id ? { ...c, status, statusAgeH: 0 } : c)) }));
        log({ action: `Corridor ${status}`, target: id, verdict: status === "open" ? "info" : "review", detail: `Status set to ${status}.${affected.length ? ` Shipments affected: ${affected.join(", ")}.` : ""}` });
        toast(`${id} marked ${status}`, status === "open" ? "ok" : "warn");
        return { affected };
      },
      addMemory: (m: { text: string; pinned?: boolean; effect?: Memory["effect"] }) => {
        if (!guard("run")) return;
        const id = uid("MEM");
        update((s) => ({ ...s, memories: [{ id, text: m.text, pinned: m.pinned ?? false, effect: m.effect, createdAt: now() }, ...s.memories] }));
        log({ action: "Memory added", target: id, detail: m.text }); toast("Memory saved");
      },
      updateMemory: (id: string, patch: Partial<Memory>) => {
        if (!guard("run")) return;
        update((s) => ({ ...s, memories: s.memories.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
        const what = patch.pinned === undefined ? "edited" : patch.pinned ? "pinned" : "unpinned";
        log({ action: `Memory ${what}`, target: id, detail: ref.current.memories.find((m) => m.id === id)?.text ?? "" }); toast(`${id} ${what}`);
      },
      deleteMemory: (id: string) => { if (!guard("run")) return; update((s) => ({ ...s, memories: s.memories.filter((m) => m.id !== id) })); log({ action: "Memory deleted", target: id, detail: "Removed from episodic memory." }); toast(`${id} deleted`, "info"); },
      setActiveIncident: (id: string | null) => update((s) => ({ ...s, session: { ...s.session, activeIncidentId: id } })),
      clearSession: () => { update((s) => ({ ...s, session: { turns: [], activeIncidentId: s.session.activeIncidentId } })); toast("Session memory cleared", "info"); },
      updateSettings: (patch: Partial<Settings>) => {
        if (!guard("configure")) return;
        update((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
        log({ action: "Settings changed", target: "Policy", detail: Object.entries(patch).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join("; ") });
      },
      updateAutomation: (id: string, patch: Partial<Automation>) => {
        if (!guard("configure")) return;
        update((s) => ({ ...s, automations: s.automations.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
        if (patch.enabled !== undefined) { log({ action: patch.enabled ? "Automation enabled" : "Automation disabled", target: id, detail: ref.current.automations.find((a) => a.id === id)!.name }); toast(`${id} ${patch.enabled ? "on" : "off"}`, "info"); }
      },
      runAutomation: async (id: string): Promise<RunOutcome | null> => {
        const s = ref.current;
        const au = s.automations.find((a) => a.id === id);
        if (!au || !guard("configure")) return null;
        if (!au.enabled) { toast(`${au.name} is off. Turn it on first.`, "warn"); return null; }
        let out: RunOutcome | null = null;
        let result = "";
        if (id === "AUTO-5") {
          const closed = new Set(s.corridors.filter((c) => c.status === "closed").map((c) => c.id));
          const sh = s.shipments.find((x) => x.corridorId && closed.has(x.corridorId) && x.timeline.length < 4);
          if (sh) { const r = await rerouteShipment(sh.id); if (r) out = { response: r, approvalId: null, shipmentId: sh.id }; result = ref.current.shipments.find((x) => x.id === sh.id)?.note ?? "Checked"; }
          else { result = "No shipment is on a closed corridor"; toast(result, "info"); }
        } else {
          let incidentId = id === "AUTO-1" ? "INC-2041" : id === "AUTO-2" ? "INC-2047" : "REQ-2052";
          if (id === "AUTO-4") {
            const low = s.sites.flatMap((x) => x.stock.filter((l) => l.dailyUse > 0).map((l) => ({ x, l, d: l.qty / l.dailyUse }))).filter((v) => v.d < 3).sort((a, b) => a.d - b.d);
            const pick = low.find((v) => !s.approvals.some((a) => a.status === "pending" && s.incidents.find((i) => i.id === a.incidentId)?.destSiteId === v.x.id)) ?? low[0];
            incidentId = pick ? createRebalance(pick.x.id, pick.l.item).id : "";
          }
          if (incidentId) { out = await runAgents({ incidentId, threshold: au.confidence, workflowId: id === "AUTO-4" || id === "AUTO-2" ? "clinic-rebalance" : id === "AUTO-3" ? "verify-quarantine" : "report-to-dispatch" });
            result = `${incidentId}: ${out.approvalId ? (out.response.answer.quarantined ? "quarantined" : "sent for approval") : out.shipmentId ? `auto-released as ${out.shipmentId}` : "replanned, no stock moved"}`; }
          else { result = "Every clinic has 3 or more days of cover"; toast(result, "info"); }
        }
        update((x) => ({ ...x, automations: x.automations.map((a) => (a.id === id ? { ...a, lastRun: now(), lastResult: result } : a)) }));
        log({ action: "Automation run", target: id, detail: `${au.name}. ${result}.` });
        return out;
      },
      saveKbDoc: (d: Omit<KbDoc, "version"> & { version?: number }) => {
        if (!guard("editKb")) return;
        const old = ref.current.kbDocs.find((x) => x.id === d.id);
        if (!old && ref.current.kbDocs.length >= 40) { toast("The knowledge base holds 40 documents at most.", "warn"); return; }
        const doc: KbDoc = { ...d, version: old ? old.version + 1 : 1 };
        update((s) => ({ ...s, kbDocs: old ? s.kbDocs.map((x) => (x.id === d.id ? doc : x)) : [doc, ...s.kbDocs] }));
        log({ action: old ? "KB edit" : "KB document added", target: d.id, detail: `${d.title}, version ${doc.version}.` }); toast(`${d.id} saved as version ${doc.version}`);
      },
      deleteKbDoc: (id: string) => { if (!guard("editKb")) return; update((s) => ({ ...s, kbDocs: s.kbDocs.filter((d) => d.id !== id) })); log({ action: "KB document deleted", target: id, detail: "Removed from retrieval." }); toast(`${id} deleted`, "info"); },
      verify: async () => { await queue.current; return verifyChain(ref.current.audit); },
      purge: () => {
        if (!guard("purge")) return;
        const clean = (i: Incident): Incident => ({ ...i, text: redactPii(i.text, i.contact ? [i.contact.name] : []).text, contact: undefined });
        update((s) => ({ ...s, incidents: s.incidents.map(clean), memories: [], session: { turns: [], activeIncidentId: s.session.activeIncidentId }, purgedAt: now() }));
        log({ action: "Right-to-Delete purge", target: "Citizen data", detail: "Contact fields removed, report text redacted, session and episodic memory cleared. PII-free audit kept." });
        toast("Citizen data and memory deleted");
      },
      reset: () => { queue.current = queue.current.then(() => { update(() => initialState()); }); sealSeed(); toast("Demo data reset", "info"); },
    };
  }, [append, sealSeed, update]);

  const value = useMemo<Store>(() => ({
    ...actions, state, hydrated, toasts,
    persona: PERSONAS.find((p) => p.role === state.role)!,
    can: (p) => PERMISSIONS[p].includes(state.role),
    // Auditors never see citizen data, whatever the toggle says.
    mask: (text, incident) => maskText(text, state.piiMask || state.role === "auditor", incident?.contact ? [incident.contact.name] : []),
  }), [actions, state, hydrated, toasts]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
