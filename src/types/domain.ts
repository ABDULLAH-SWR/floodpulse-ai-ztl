export type Role = "user" | "admin" | "auditor";
export type Priority = "P1" | "P2" | "P3" | "P4";
export type ItemId =
  | "ORS" | "WATER_TAB" | "ANTIVENOM" | "INSULIN" | "AMOX_DT" | "DRESSING" | "DELIVERY_KIT" | "VACCINE_CARRIER";
export type AgentId = "commander" | "triage" | "stock" | "dispatch" | "guardian";
export type WorkflowId = "report-to-dispatch" | "clinic-rebalance" | "verify-quarantine";
export type EngineMode = "live" | "fallback";

export interface Persona { role: Role; name: string; title: string; blurb: string }
export interface Item { id: ItemId; name: string; unit: string; unitCostBdt: number; coldChain: boolean }
export interface Need { item: ItemId; qty: number }
export interface SeverityInputs { medical: number; exposure: number; access: number; vulnerability: number }
export interface Contact { name: string; phone: string; nid?: string }
export interface Location { upazila: string; district: string; node: string; x: number; y: number }

export type IncidentStatus =
  | "new" | "awaiting_approval" | "dispatched" | "delivered" | "quarantined" | "merged" | "rejected";

export interface Incident {
  id: string;
  title: string;
  upazila: string;
  district: string;
  /** Destination node in the corridor graph. */
  node: string;
  /** Facility whose stock increases when the shipment is approved. */
  destSiteId?: string;
  text: string;
  needs: Need[];
  headcount: number;
  /** Omitted for new reports: the engine infers them from the text. */
  inputs?: SeverityInputs;
  severity?: number;
  status: IncidentStatus;
  verification: "verified" | "unverified";
  signals: string[];
  reportedAt: string;
  /** Citizen data. Cleared by Purge, never sent to the model. */
  contact?: Contact;
  mergedInto?: string;
}

export interface StockLine { item: ItemId; qty: number; dailyUse: number; expiry: string }
export interface Site {
  id: string; name: string; kind: "depot" | "hub" | "hospital" | "clinic";
  district: string; node: string; staffed: boolean; stock: StockLine[];
}

export interface Corridor {
  id: string; name: string; from: string; to: string;
  mode: "road" | "boat" | "road + boat" | "truck";
  status: "open" | "degraded" | "closed";
  transitH: number; reliability: number; statusAgeH: number; note: string;
}

export interface KbDoc {
  id: string; title: string; body: string; version: number; owner: string; tags: string[]; effectiveDate: string;
}

export interface MemoryEffect { type: "reserve"; pct: number; item: ItemId; siteId: string }
export interface Memory { id: string; text: string; pinned: boolean; effect?: MemoryEffect; createdAt: string }
export interface SessionTurn { id: string; who: "user" | "agent"; text: string; at: string; incidentId?: string }

export interface Settings {
  confidenceThreshold: number;
  valueLimitBdt: number;
  coldMaxHours: number;
  severityGate: number;
  agents: { triage: boolean; stock: boolean; dispatch: boolean };
  residency: string;
  retentionDays: number;
  zeroTraining: boolean;
}

export interface Allocation {
  siteId: string; siteName: string; item: ItemId; qty: number;
  /** Most this site can release for the item after floors and reserves. */
  maxQty: number;
  corridorIds: string[]; transitH: number; valueBdt: number;
}
export interface Gate { id: "severity" | "value" | "cold" | "confidence" | "guardian"; label: string; fired: boolean; detail: string }
export interface CorridorOption { corridorId: string; name: string; siteId: string; transitH: number; decision: "chosen" | "viable" | "rejected"; reason: string }

export interface Answer {
  /** Written recommendation (model in live mode, template in fallback). */
  summary: string;
  /** Deterministic one-line plan. Always the source of truth. */
  rulePlan: string;
  rationale: string;
  severity: number; severityInputs: SeverityInputs; priority: Priority;
  allocations: Allocation[]; shortfall: Need[];
  corridorId: string | null; corridorOptions: CorridorOption[];
  valueBdt: number; gates: Gate[]; requiresApproval: boolean; confidence: number;
  quarantined: boolean; duplicateOf: string | null; overlapPct: number;
  memoryApplied: string[];
}
export interface SafetyVerdict {
  status: "pass" | "review" | "blocked"; reasons: string[];
  piiRedacted: { total: number; byType: Record<string, number>; sample: string };
  injection: { detected: boolean; matches: string[] };
  groundedness: { score: number; valid: number; dropped: string[] };
}
export interface Citation { docId: string; title: string; snippet: string; score: number; source: "Rule" | "Model" }
export interface TraceStep {
  agent: AgentId; name: string; source: "Rule" | "Model";
  input: string; output: string[]; citations: string[];
  /** Measured milliseconds; null for seeded history that was never timed. */
  latencyMs: number | null;
  confidence: number; verdict: "pass" | "review" | "blocked" | "skipped"; memoryApplied: string[];
}

export type AuditVerdict = "pass" | "review" | "blocked" | "approved" | "rejected" | "info";
export interface AuditEntry {
  id: string; at: string; actor: string; role: Role | "system"; agent: AgentId | null;
  action: string; target: string; district: string; verdict: AuditVerdict; detail: string;
  prevHash?: string; hash?: string;
}

export interface RunContext { incident: Incident | null; sites: Site[]; corridors: Corridor[]; recentIncidents: Incident[] }
export interface RunRequest {
  input: { text: string; workflowId: WorkflowId; context: RunContext };
  kbDocs: KbDoc[]; pinnedMemory: Memory[]; settings: Settings;
}
export interface RunResponse {
  answer: Answer; trace: TraceStep[]; citations: Citation[]; safetyVerdict: SafetyVerdict;
  auditEntries: AuditEntry[]; engine: EngineMode; engineNote: string; totalMs: number;
}

export interface StockEvidence { siteId: string; item: ItemId; before: number; after: number }
export interface Approval {
  id: string; incidentId: string; workflowId: WorkflowId; title: string; district: string;
  kind: "dispatch" | "rebalance" | "quarantine";
  status: "pending" | "approved" | "rejected" | "released" | "merged";
  createdAt: string; result: RunResponse;
  decidedBy?: string; decidedAt?: string; reason?: string; evidence?: StockEvidence[];
}

export const SHIPMENT_STEPS = ["Allocated", "Loaded", "In transit", "Delivered"] as const;
export type ShipmentStep = (typeof SHIPMENT_STEPS)[number];
export interface Shipment {
  id: string; incidentId: string; district: string; destination: string; allocations: Allocation[];
  corridorId: string | null; transitH: number; valueBdt: number; approvedBy: string;
  timeline: { step: ShipmentStep; at: string }[]; note?: string;
}

export interface Automation {
  id: string; name: string; trigger: string; condition: string; action: string; gate: string; audit: string;
  enabled: boolean; confidence: number; lastRun: string | null; lastResult: string;
}
export interface TrendPoint { day: string; hours: number }

export interface AppState {
  role: Role; piiMask: boolean; incidents: Incident[]; sites: Site[]; corridors: Corridor[]; kbDocs: KbDoc[];
  memories: Memory[]; session: { turns: SessionTurn[]; activeIncidentId: string | null };
  settings: Settings; automations: Automation[]; approvals: Approval[]; shipments: Shipment[];
  audit: AuditEntry[]; trend: TrendPoint[]; lastEngine: EngineMode | null; purgedAt: string | null;
}
