import type { AppState, Approval, Incident, Memory, RunRequest, RunResponse, Site, WorkflowId, Corridor, KbDoc, Settings } from "@/types/domain";
import { DEFAULT_SETTINGS, incidentSeverity, runEngine } from "./ai/engine";
import { AUDIT_SEED, AUTOMATIONS, CORRIDORS, INCIDENTS, KB_DOCS, MEMORIES, SHIPMENTS, SITES, TREND } from "./seed";

export function buildRequest(o: { incident: Incident; workflowId: WorkflowId; incidents: Incident[]; sites: Site[]; corridors: Corridor[]; kbDocs: KbDoc[]; memories: Memory[]; settings: Settings; text?: string }): RunRequest {
  return {
    input: { text: (o.text ?? o.incident.text).slice(0, 4000), workflowId: o.workflowId, context: { incident: o.incident, sites: o.sites, corridors: o.corridors, recentIncidents: o.incidents.filter((i) => i.id !== o.incident.id).slice(-60) } },
    kbDocs: o.kbDocs.slice(0, 40), pinnedMemory: o.memories.filter((m) => m.pinned), settings: o.settings,
  };
}

/** Seeded approvals come from the same engine as live runs, so the queue can never disagree with the rules. */
function seedApproval(id: string, incidentId: string, workflowId: WorkflowId, kind: Approval["kind"], createdAt: string): Approval {
  const incident = INCIDENTS.find((i) => i.id === incidentId)!;
  const r = runEngine(buildRequest({ incident, workflowId, incidents: INCIDENTS, sites: SITES, corridors: CORRIDORS, kbDocs: KB_DOCS, memories: MEMORIES, settings: DEFAULT_SETTINGS }), "Seeded by the rule engine");
  const result: RunResponse = { ...r, trace: r.trace.map((t) => ({ ...t, latencyMs: null })), auditEntries: [], totalMs: 0 };
  return { id, incidentId, workflowId, kind, title: incident.title, district: incident.district, status: "pending", createdAt, result };
}

export function initialState(): AppState {
  return {
    role: "admin", piiMask: true, incidents: INCIDENTS.map((i) => ({ ...i, severity: incidentSeverity(i, CORRIDORS) })), sites: SITES, corridors: CORRIDORS, kbDocs: KB_DOCS, memories: MEMORIES,
    session: { turns: [], activeIncidentId: "INC-2041" }, settings: DEFAULT_SETTINGS, automations: AUTOMATIONS,
    approvals: [
      seedApproval("APR-501", "INC-2041", "report-to-dispatch", "dispatch", "2026-07-18T02:12:01.000Z"),
      seedApproval("APR-502", "INC-2044", "report-to-dispatch", "dispatch", "2026-07-17T22:34:02.000Z"),
      seedApproval("APR-503", "INC-2047", "clinic-rebalance", "rebalance", "2026-07-18T02:47:01.000Z"),
      seedApproval("APR-504", "REQ-2052", "verify-quarantine", "quarantine", "2026-07-18T02:01:01.000Z"),
    ],
    shipments: SHIPMENTS, audit: AUDIT_SEED, trend: TREND, lastEngine: null, purgedAt: null,
  };
}
