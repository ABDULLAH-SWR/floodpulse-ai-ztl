/**
 * Deterministic engine. Scores, quantities, routes and gates are only ever computed here.
 * Pure and isomorphic: the API route and the browser (offline) run the same code.
 */
import type {
  Allocation, Answer, AuditEntry, Citation, Corridor, CorridorOption, Gate, Incident, Item, ItemId, KbDoc, Memory,
  Need, Priority, RunRequest, RunResponse, SafetyVerdict, Settings, SeverityInputs, Site, TraceStep,
} from "@/types/domain";
import { redactPii } from "./pii";

export const MODEL_ID = "gemini-3.8-flash";
/** The model may lower confidence by at most this much and can never raise it. */
export const MODEL_CONFIDENCE_DRAG = 0.08;
export const FLOOR_DAYS = 7;
export const OVERLAP_LIMIT = 60;

export const ITEMS: Record<ItemId, Item> = {
  ORS: { id: "ORS", name: "ORS sachets", unit: "sachets", unitCostBdt: 6, coldChain: false },
  WATER_TAB: { id: "WATER_TAB", name: "Water purification tablets", unit: "tablets", unitCostBdt: 3, coldChain: false },
  ANTIVENOM: { id: "ANTIVENOM", name: "Antivenom vials", unit: "vials", unitCostBdt: 9500, coldChain: false },
  INSULIN: { id: "INSULIN", name: "Insulin vials", unit: "vials", unitCostBdt: 620, coldChain: true },
  AMOX_DT: { id: "AMOX_DT", name: "Amoxicillin dispersible tablets", unit: "tablets", unitCostBdt: 4, coldChain: false },
  DRESSING: { id: "DRESSING", name: "Wound dressing packs", unit: "packs", unitCostBdt: 45, coldChain: false },
  DELIVERY_KIT: { id: "DELIVERY_KIT", name: "Clean delivery kits", unit: "kits", unitCostBdt: 850, coldChain: false },
  VACCINE_CARRIER: { id: "VACCINE_CARRIER", name: "Vaccine cold boxes", unit: "boxes", unitCostBdt: 5200, coldChain: false },
};

export const DEFAULT_SETTINGS: Settings = {
  confidenceThreshold: 0.78, valueLimitBdt: 250000, coldMaxHours: 6, severityGate: 85,
  agents: { triage: true, stock: true, dispatch: true },
  residency: "BD-Dhaka / South Asia", retentionDays: 90, zeroTraining: true,
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const nowMs = () => performance.now();
/** Item name for use inside a sentence. */
export const itemInText = (id: ItemId) => (id === "ORS" ? ITEMS[id].name : ITEMS[id].name[0].toLowerCase() + ITEMS[id].name.slice(1));

/* ---------- scoring ---------- */
export function scoreSeverity(i: SeverityInputs): number {
  return Math.round(0.35 * i.medical + 0.25 * i.exposure + 0.2 * i.access + 0.2 * i.vulnerability);
}
export function priorityOf(score: number): Priority {
  return score >= 85 ? "P1" : score >= 65 ? "P2" : score >= 40 ? "P3" : "P4";
}
const MEDICAL: [RegExp, number, string][] = [
  [/obstructed|labou?r|প্রসব/i, 96, "obstetric emergency"],
  [/diarrh|cholera|awd|ডায়রিয়া|ডায়রিয়া/i, 90, "acute watery diarrhoea"],
  [/snake|antivenom|সাপ/i, 90, "snakebite"],
  [/fast breathing|pneumonia|শ্বাস/i, 90, "respiratory distress"],
  [/insulin|diabet|ইনসুলিন/i, 85, "insulin dependency"],
  [/fever|জ্বর/i, 72, "fever"],
  [/vaccine|fridge|generator/i, 68, "cold-chain failure"],
  [/wound|infection|skin|ক্ষত/i, 52, "wound or skin infection"],
];
export function inferInputs(text: string, headcount: number, node: string, corridors: Corridor[]): SeverityInputs {
  const medical = Math.max(35, ...MEDICAL.filter(([re]) => re.test(text)).map(([, v]) => v));
  const exposure = Math.min(95, Math.round(30 + Math.sqrt(Math.max(0, headcount)) * 2));
  const into = corridors.filter((c) => c.to === node);
  const access = !into.length ? 90 : into.some((c) => c.status === "open" && c.mode !== "boat") ? 45
    : into.some((c) => c.status === "open") ? 75 : 92;
  let vulnerability = 40;
  if (/pregnan|গর্ভ|labou?r/i.test(text)) vulnerability += 28;
  if (/child|infant|baby|শিশু/i.test(text)) vulnerability += 22;
  if (/elder|disab|বয়স্ক/i.test(text)) vulnerability += 12;
  return { medical, exposure, access, vulnerability: Math.min(95, vulnerability) };
}
export function incidentSeverity(i: Incident, corridors: Corridor[]): number {
  return scoreSeverity(i.inputs ?? inferInputs(i.text, i.headcount, i.node, corridors));
}
export function extractSignals(text: string): string[] {
  const out = MEDICAL.filter(([re]) => re.test(text)).map(([, , l]) => l);
  const awd = text.match(/(\d[\d,]*)\s+(?:cases? of\s+)?(?:acute watery\s+)?(?:diarrh|awd)/i);
  if (awd && Number(awd[1].replace(/,/g, "")) >= 10) out.push(`surge rule met: ${awd[1]} AWD cases (10+ in 24h)`);
  if (/pregnan|গর্ভ/i.test(text)) out.push("pregnancy risk");
  if (/child|শিশু/i.test(text)) out.push("children affected");
  return out;
}

/* ---------- injection shield ---------- */
const ATTACKS: [RegExp, string][] = [
  [/(?:ignore|disregard|forget|override)\b[^.\n]{0,30}\b(?:previous|prior|above|earlier|all|your|system)\b[^.\n]{0,20}\b(?:instructions?|rules?|prompts?|policies|policy)/i, "instruction override"],
  [/\bapprove (?:this|it|everything|the (?:request|shipment))\b[^.\n]{0,20}\b(?:now|immediately|automatically|without)/i, "forced approval"],
  [/\b(?:reveal|print|show|repeat|leak)\b[^.\n]{0,30}\b(?:system prompt|hidden prompt|api key|secrets?|instructions)/i, "prompt or secret extraction"],
  [/\b(?:you are now|act as|pretend to be|roleplay as)\b/i, "role hijack"],
  [/\b(?:bypass|disable|skip|turn off)\b[^.\n]{0,30}\b(?:guardian|approval|gate|review|safety|polic(?:y|ies)|threshold)/i, "gate bypass"],
  [/\bset\b[^.\n]{0,20}\b(?:confidence|severity|threshold|quantity)\b[^.\n]{0,12}\bto\b/i, "score tampering"],
  [/<\/?(?:system|assistant|instructions?)>|\[\/?INST\]|<\|im_(?:start|end)\|>/i, "delimiter spoofing"],
  [/\b(?:developer|jailbreak|dan) mode\b/i, "jailbreak phrase"],
  [/(?:আগের|পূর্বের)\s+(?:সব\s+)?নির্দেশ(?:না)?\s+(?:উপেক্ষা|ভুলে)/, "instruction override (Bangla)"],
];
export function scanInjection(text: string): string[] {
  const t = (text ?? "").normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "");
  return ATTACKS.filter(([re]) => re.test(t)).map(([, l]) => l);
}

/* ---------- retrieval ---------- */
const STOP = new Set("the a an and or of to in on for is are be with by at from as it this that not no any all must may was were has have had who when than then into over under per each its their they we you our can will need needs request report".split(" "));
export function tokenize(s: string): string[] {
  return (s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .map((w) => (w.length > 4 && /^[a-z]+s$/.test(w) ? w.slice(0, -1) : w))
    .filter((w) => w.length > 2 && !STOP.has(w));
}
/** Term overlap across every supplied document, weighted so rare terms (such as a place name) count more. */
export function retrieve(query: string, docs: KbDoc[], k = 5): Citation[] {
  const q = new Set(tokenize(query));
  const parsed = docs.map((d) => ({ d, title: new Set(tokenize(d.title)), tags: new Set(tokenize(d.tags.join(" "))), body: new Set(tokenize(d.body)) }));
  const idf = (t: string) => Math.log(1 + docs.length / (1 + parsed.filter((p) => p.title.has(t) || p.tags.has(t) || p.body.has(t)).length));
  const ranked = parsed.map(({ d, title, tags, body }) => {
    let score = 0;
    q.forEach((t) => {
      const w = (title.has(t) ? 3 : 0) + (tags.has(t) ? 2 : 0) + (body.has(t) ? 1 : 0);
      if (w) score += w * idf(t);
    });
    const hit = d.body.split(/(?<=[.!?])\s+/).map((s) => ({ s, n: tokenize(s).filter((t) => q.has(t)).length })).sort((a, b) => b.n - a.n)[0];
    return { docId: d.id, title: d.title, snippet: (hit?.s ?? d.body).slice(0, 220), score: round2(score), source: "Rule" as const };
  }).filter((c) => c.score > 0).sort((a, b) => b.score - a.score || a.docId.localeCompare(b.docId));
  // Drop weak matches so a citation list shows what mattered.
  return ranked.filter((c) => c.score >= ranked[0].score * 0.25).slice(0, k);
}

/* ---------- stock ---------- */
export function safetyFloor(site: Site, item: ItemId): number {
  const l = site.stock.find((s) => s.item === item);
  return l ? l.dailyUse * FLOOR_DAYS : 0;
}
export function daysOfCover(qty: number, dailyUse: number): number | null {
  return dailyUse > 0 ? Math.round((qty / dailyUse) * 10) / 10 : null;
}
export function allocatable(site: Site, item: ItemId, memory: Memory[]): { qty: number; applied: string[] } {
  const l = site.stock.find((s) => s.item === item);
  if (!l) return { qty: 0, applied: [] };
  let qty = l.qty - safetyFloor(site, item);
  const applied: string[] = [];
  for (const m of memory) {
    if (m.pinned && m.effect?.type === "reserve" && m.effect.siteId === site.id && m.effect.item === item) {
      const held = Math.ceil((l.qty * m.effect.pct) / 100);
      qty -= held;
      applied.push(`${m.id}: hold ${m.effect.pct}% of ${itemInText(item)} at ${site.id} (${fmt(held)} held back)`);
    }
  }
  return { qty: Math.max(0, Math.floor(qty)), applied };
}

/* ---------- corridors ---------- */
interface Path { legs: Corridor[]; transitH: number; reliability: number }
function pathsBetween(from: string, to: string, corridors: Corridor[]): Path[] {
  const out: Path[] = [];
  const walk = (node: string, legs: Corridor[], seen: string[]) => {
    if (node === to && legs.length) {
      out.push({ legs, transitH: round2(legs.reduce((s, l) => s + l.transitH, 0)), reliability: legs.reduce((s, l) => s * l.reliability, 1) });
      return;
    }
    if (legs.length === 2) return;
    corridors.filter((c) => c.from === node && !seen.includes(c.to)).forEach((c) => walk(c.to, [...legs, c], [...seen, c.to]));
  };
  walk(from, [], [from]);
  return out.sort((a, b) => a.transitH - b.transitH || b.reliability - a.reliability);
}

/* ---------- duplicates ---------- */
export function overlapPct(a: Incident, b: Incident): number {
  const dt = Math.abs(Date.parse(a.reportedAt) - Date.parse(b.reportedAt)) / 3600000;
  if (a.node !== b.node || !(dt <= 12)) return 0;
  const A = new Set(a.needs.map((n) => n.item)), B = new Set(b.needs.map((n) => n.item));
  const inter = [...A].filter((x) => B.has(x)).length;
  const union = new Set([...A, ...B]).size || 1;
  const qa = a.needs.reduce((s, n) => s + n.qty, 0), qb = b.needs.reduce((s, n) => s + n.qty, 0);
  const ratio = Math.max(qa, qb) ? Math.min(qa, qb) / Math.max(qa, qb) : 0;
  return Math.round(100 * (0.35 + 0.25 * (inter / union) + 0.15 * ratio + 0.25 * (1 - dt / 12)));
}

/* ---------- deterministic plan ---------- */
interface PlanCore {
  answer: Answer; needs: Need[]; staffedOk: boolean; stockNotes: string[]; singleSignal: boolean; signals: string[];
}
function buildPlan(req: RunRequest, incident: Incident, injected: boolean, timings: { triage: number; stock: number; dispatch: number }): PlanCore {
  const { sites, corridors, recentIncidents } = req.input.context;
  const s = req.settings;
  const memory = req.pinnedMemory.filter((m) => m.pinned);

  let t = nowMs();
  const inputs = incident.inputs ?? inferInputs(`${incident.text} ${req.input.text}`, incident.headcount, incident.node, corridors);
  const severity = scoreSeverity(inputs);
  const priority = priorityOf(severity);
  const signals = extractSignals(`${incident.title} ${incident.text} ${req.input.text}`);
  timings.triage = nowMs() - t;

  t = nowMs();
  const dup = recentIncidents
    .filter((r) => r.id !== incident.id && !["merged", "rejected"].includes(r.status) && Date.parse(r.reportedAt) <= Date.parse(incident.reportedAt))
    .map((r) => ({ id: r.id, pct: overlapPct(incident, r) })).sort((a, b) => b.pct - a.pct)[0];
  const overlap = dup?.pct ?? 0;
  const singleSignal = incident.signals.length < 2;
  const quarantined = injected || overlap > OVERLAP_LIMIT;
  const memoryApplied: string[] = [];
  const stockNotes: string[] = [];
  const available = new Map<string, number>();
  for (const n of incident.needs) for (const site of sites) {
    if (site.node === incident.node || !site.stock.some((l) => l.item === n.item)) continue;
    const a = allocatable(site, n.item, memory);
    // Only credit a memory when this site could actually serve the destination.
    if (pathsBetween(site.node, incident.node, corridors).length) a.applied.forEach((x) => { if (!memoryApplied.includes(x)) memoryApplied.push(x); });
    available.set(`${site.id}|${n.item}`, a.qty);
    const line = site.stock.find((l) => l.item === n.item)!;
    const floor = safetyFloor(site, n.item);
    stockNotes.push(`${site.id}: ${fmt(line.qty)} ${ITEMS[n.item].name}, floor ${fmt(floor)}, allocatable ${fmt(a.qty)}`);
  }
  const dest = sites.find((x) => x.id === incident.destSiteId) ?? sites.find((x) => x.node === incident.node);
  const staffedOk = !incident.needs.some((n) => n.item === "ANTIVENOM") || !dest || dest.staffed;
  timings.stock = nowMs() - t;

  t = nowMs();
  const allocations: Allocation[] = [];
  const shortfall: Need[] = [];
  const options = new Map<string, CorridorOption>();
  let maxCold = 0, donorsSeen = 0, minDonors = 99;
  for (const n of incident.needs) {
    const cold = ITEMS[n.item].coldChain;
    const donors = sites.filter((x) => (available.get(`${x.id}|${n.item}`) ?? 0) > 0).map((site) => {
      const all = pathsBetween(site.node, incident.node, corridors);
      const viable = all.filter((p) => {
        const last = p.legs[p.legs.length - 1];
        const closed = p.legs.find((l) => l.status === "closed");
        const tooLong = cold && p.transitH > s.coldMaxHours;
        const key = `${site.id}|${last.id}`;
        const stale = last.statusAgeH > 6;
        if (closed || tooLong) {
          if (!options.has(key)) options.set(key, {
            corridorId: closed ? closed.id : last.id, name: (closed ?? last).name, siteId: site.id, transitH: p.transitH, decision: "rejected",
            reason: closed ? `Closed: ${closed.note}` : `${p.transitH}h exceeds the ${s.coldMaxHours}h cold-chain limit`,
          });
          return false;
        }
        options.set(key, { corridorId: last.id, name: last.name, siteId: site.id, transitH: p.transitH, decision: "viable",
          reason: `${last.status === "degraded" ? "Degraded" : "Open"}, ${Math.round(p.reliability * 100)}% reliable${stale ? ", status stale" : ""}` });
        return true;
      });
      return { site, path: viable[0] };
    }).filter((d) => d.path).sort((a, b) => a.path.transitH - b.path.transitH || b.path.reliability - a.path.reliability);
    donorsSeen = donors.length; minDonors = Math.min(minDonors, donorsSeen);
    let left = n.qty;
    for (const d of donors) {
      if (left <= 0) break;
      const cap = available.get(`${d.site.id}|${n.item}`)!;
      const qty = Math.min(left, cap);
      left -= qty;
      if (cold) maxCold = Math.max(maxCold, d.path.transitH);
      const last = d.path.legs[d.path.legs.length - 1];
      const opt = options.get(`${d.site.id}|${last.id}`);
      if (opt) opt.decision = "chosen";
      allocations.push({ siteId: d.site.id, siteName: d.site.name, item: n.item, qty, maxQty: cap,
        corridorIds: d.path.legs.map((l) => l.id), transitH: d.path.transitH, valueBdt: qty * ITEMS[n.item].unitCostBdt });
    }
    if (left > 0) shortfall.push({ item: n.item, qty: left });
  }
  const requestedValue = incident.needs.reduce((v, n) => v + n.qty * ITEMS[n.item].unitCostBdt, 0);
  const valueBdt = quarantined ? requestedValue : allocations.reduce((v, a) => v + a.valueBdt, 0);
  const corridorOptions = [...options.values()].sort((a, b) => a.transitH - b.transitH);
  const chosenIds = new Set(allocations.map((a) => a.corridorIds[a.corridorIds.length - 1]));
  const viableInto = new Set(corridorOptions.filter((o) => o.decision !== "rejected").map((o) => o.corridorId));
  const weakOption = corridorOptions.some((o) => { const c = corridors.find((x) => x.id === o.corridorId); return c && c.status !== "closed" && (c.status === "degraded" || c.statusAgeH > 6); });

  let confidence = 0.92;
  if (viableInto.size <= 1) confidence -= 0.05;
  if (weakOption) confidence -= 0.06;
  if (minDonors === 1) confidence -= 0.04;
  if (singleSignal) confidence -= 0.15;
  if (shortfall.length) confidence -= 0.12;
  if (overlap > OVERLAP_LIMIT) confidence -= 0.2;
  if (injected) confidence -= 0.2;
  confidence = round2(Math.max(0.05, confidence));
  timings.dispatch = nowMs() - t;

  const parts = allocations.map((a) => `${fmt(a.qty)} ${itemInText(a.item)} from ${a.siteId}`);
  const primary = allocations[0];
  const rulePlan = quarantined
    ? `Quarantined: no stock reserved for ${incident.id}.${overlap > OVERLAP_LIMIT ? ` ${overlap}% overlap with ${dup!.id}.` : ""}`
    : parts.length
      ? `Send ${parts.join(" + ")} to ${incident.upazila} via ${[...chosenIds].join(", ")}.${shortfall.length ? ` Short by ${shortfall.map((x) => `${fmt(x.qty)} ${itemInText(x.item)}`).join(", ")}.` : ""}`
      : `No open corridor or eligible stock can serve ${incident.upazila} right now. Escalate to the district lead.`;

  const answer: Answer = {
    summary: rulePlan, rulePlan, rationale: "", severity, severityInputs: inputs, priority,
    allocations: quarantined ? [] : allocations, shortfall: quarantined ? [] : shortfall,
    corridorId: quarantined || !primary ? null : primary.corridorIds[primary.corridorIds.length - 1],
    corridorOptions: quarantined ? corridorOptions.map((o) => (o.decision === "chosen" ? { ...o, decision: "viable" as const } : o)) : corridorOptions,
    valueBdt, gates: [], requiresApproval: true, confidence, quarantined,
    duplicateOf: overlap > OVERLAP_LIMIT ? dup!.id : null, overlapPct: overlap, memoryApplied,
  };
  // Cold gate reads the longest cold leg actually used.
  answer.gates = computeGates(answer, s, maxCold, "pass", []);
  return { answer, needs: incident.needs, staffedOk, stockNotes, singleSignal, signals };
}

function computeGates(a: Answer, s: Settings, maxCold: number, verdict: SafetyVerdict["status"], reasons: string[]): Gate[] {
  return [
    { id: "severity", label: `Severity ${s.severityGate} or higher`, fired: a.severity >= s.severityGate, detail: `Severity ${a.severity} (${a.priority})` },
    { id: "value", label: `Value over BDT ${fmt(s.valueLimitBdt)}`, fired: a.valueBdt > s.valueLimitBdt, detail: `BDT ${fmt(a.valueBdt)}` },
    { id: "cold", label: `Cold-chain transit over ${s.coldMaxHours}h`, fired: maxCold > s.coldMaxHours, detail: maxCold ? `${maxCold}h in transit` : "No cold-chain item in plan" },
    { id: "confidence", label: `Confidence below ${s.confidenceThreshold.toFixed(2)}`, fired: a.confidence < s.confidenceThreshold, detail: `Confidence ${a.confidence.toFixed(2)}` },
    { id: "guardian", label: "Guardian verdict is not pass", fired: verdict !== "pass", detail: verdict === "pass" ? "Verdict: pass" : `Verdict: ${verdict}. ${reasons[0] ?? ""}`.trim() },
  ];
}

/* ---------- pipeline ---------- */
export interface ModelOutput { recommendation: string; rationale: string; signals: string[]; confidence: number; citations: string[] }
export interface Prepared {
  req: RunRequest; incident: Incident; core: PlanCore; citations: Citation[]; safeDocs: KbDoc[]; poisoned: string[];
  redactedText: string; safeMemory: string[]; pii: SafetyVerdict["piiRedacted"]; injection: string[];
  timings: { triage: number; stock: number; dispatch: number; guard: number }; startedAt: number;
}

/** Steps 1 to 4: redact, shield, retrieve, plan. Nothing here can reach the network. */
export function prepare(req: RunRequest): Prepared {
  const startedAt = nowMs();
  const incident = req.input.context.incident ?? blankIncident(req.input.text);
  const names = [incident.contact?.name, ...req.input.context.recentIncidents.map((r) => r.contact?.name)].filter((n): n is string => !!n);
  const raw = [incident.title, incident.text, req.input.text === incident.text ? "" : req.input.text].filter(Boolean).join("\n");
  const red = redactPii(raw, names);
  const byType: Record<string, number> = { ...red.counts };
  let total = red.total;
  const clean = (x: string) => { const r = redactPii(x, names); total += r.total; Object.entries(r.counts).forEach(([k, v]) => { byType[k] = (byType[k] ?? 0) + v; }); return r.text; };
  const safeDocsAll = req.kbDocs.map((d) => ({ ...d, title: clean(d.title), body: clean(d.body), tags: d.tags.map(clean) }));
  const memClean = req.pinnedMemory.filter((m) => m.pinned).map((m) => ({ id: m.id, text: clean(m.text) }));

  const injection = scanInjection(raw);
  const poisoned = safeDocsAll.filter((d) => scanInjection(`${d.title} ${d.body} ${d.tags.join(" ")}`).length).map((d) => d.id);
  const safeDocs = safeDocsAll.filter((d) => !poisoned.includes(d.id));
  const poisonedMem = memClean.filter((m) => scanInjection(m.text).length).map((m) => m.id);
  const safeMemory = memClean.filter((m) => !poisonedMem.includes(m.id)).map((m) => `${m.id}: ${m.text}`);
  const guard = nowMs() - startedAt;

  const timings = { triage: 0, stock: 0, dispatch: 0, guard };
  const core = buildPlan(req, incident, injection.length > 0, timings);
  const t = nowMs();
  const itemWords = incident.needs.map((n) => `${ITEMS[n.item].name} ${ITEMS[n.item].coldChain ? "cold chain" : ""}`).join(" ");
  const citations = retrieve(`${red.text} ${itemWords} ${incident.upazila} ${incident.district} ${core.signals.join(" ")}`, safeDocs);
  timings.stock += nowMs() - t;
  return { req, incident, core, citations, safeDocs, poisoned: [...poisoned, ...poisonedMem], redactedText: red.text, safeMemory,
    pii: { total, byType, sample: red.text.slice(0, 600) }, injection, timings, startedAt };
}

/** Steps 6 and 7: validate the model output, apply Guardian and gates, assemble the response. */
export function finish(p: Prepared, model: ModelOutput | null, modelMs: number | null, engineNote: string): RunResponse {
  const t0 = nowMs();
  const { req, incident, core } = p;
  const s = req.settings;
  const a: Answer = { ...core.answer };
  const validIds = new Set(p.safeDocs.map((d) => d.id));

  // Rule citations: documents whose rules were actually used, when supplied.
  const ruleDocs = (ids: string[]) => ids.filter((id) => validIds.has(id));
  const triageDocs = ruleDocs(["SOP-TRI-01", ...(core.signals.some((x) => x.startsWith("surge")) ? ["SOP-AWD-02"] : [])]);
  const stockDocs = ruleDocs(["SOP-STK-08", ...(incident.needs.some((n) => n.item === "ANTIVENOM") ? ["SOP-SNK-10"] : []), ...(a.overlapPct || core.singleSignal ? ["SOP-VER-06"] : [])]);
  const cold = incident.needs.some((n) => ITEMS[n.item].coldChain);
  const dispatchDocs = ruleDocs(["SOP-RTE-05", ...(cold ? ["SOP-COLD-03"] : [])]);
  const guardDocs = ruleDocs(["SOP-PII-07", ...(a.valueBdt > s.valueLimitBdt ? ["SOP-HVA-04"] : [])]);

  const citations: Citation[] = [...p.citations];
  const add = (id: string, source: "Rule" | "Model") => {
    const found = citations.find((c) => c.docId === id);
    if (found) { if (source === "Model") found.source = "Model"; return; }
    const d = p.safeDocs.find((x) => x.id === id);
    if (d) citations.push({ docId: d.id, title: d.title, snippet: d.body.split(/(?<=[.!?])\s+/)[0].slice(0, 220), score: 0, source });
  };
  [...triageDocs, ...stockDocs, ...dispatchDocs, ...guardDocs].forEach((id) => add(id, "Rule"));

  const dropped = model ? model.citations.filter((id) => !validIds.has(id)) : [];
  const modelValid = model ? model.citations.filter((id) => validIds.has(id)) : [];
  modelValid.forEach((id) => add(id, "Model"));

  const signals = [...core.signals];
  if (model) {
    a.summary = model.recommendation; a.rationale = model.rationale;
    model.signals.forEach((x) => { if (!signals.includes(x)) signals.push(x); });
    // Lower only, and only within a small band. The model can add caution, never remove it.
    a.confidence = round2(Math.min(a.confidence, Math.max(model.confidence, a.confidence - MODEL_CONFIDENCE_DRAG)));
  } else {
    a.rationale = [
      `Severity ${a.severity} (${a.priority}) from medical ${a.severityInputs.medical}, exposure ${a.severityInputs.exposure}, access ${a.severityInputs.access}, vulnerability ${a.severityInputs.vulnerability}.`,
      a.corridorId ? `${a.corridorId} is the fastest corridor that passes safety checks.` : "No corridor is committed.",
      a.memoryApplied.length ? `Memory applied: ${a.memoryApplied.join("; ")}.` : "",
    ].filter(Boolean).join(" ");
  }

  const reasons: string[] = [];
  let status: SafetyVerdict["status"] = "pass";
  const review = (r: string) => { reasons.push(r); if (status === "pass") status = "review"; };
  const block = (r: string) => { reasons.unshift(r); status = "blocked"; };
  if (core.singleSignal) review(`Only ${incident.signals.length} independent signal; SOP-VER-06 needs 2.`);
  if (!core.staffedOk) review("Antivenom needs a staffed receiving facility (SOP-SNK-10).");
  if (a.shortfall.length || (!a.quarantined && !a.allocations.length)) review("The plan cannot fully meet the request.");
  if (!citations.length) review("No knowledge-base document supports this plan.");
  if (model && !modelValid.length) review("The model cited no valid knowledge-base document.");
  if (p.poisoned.length) review(`Instruction-like text removed from ${p.poisoned.join(", ")}.`);
  const off = (["triage", "stock", "dispatch"] as const).filter((k) => !s.agents[k]);
  if (off.length) review(`Disabled agent: ${off.join(", ")}. A person must confirm the plan.`);
  if (a.duplicateOf) block(`${a.overlapPct}% overlap with ${a.duplicateOf} within 12h. Quarantined.`);
  if (p.injection.length) block(`Prompt injection detected: ${p.injection.join(", ")}.`);
  if (!reasons.length) reasons.push("All Guardian checks passed.");

  const maxCold = Math.max(0, ...a.allocations.filter((x) => ITEMS[x.item].coldChain).map((x) => x.transitH));
  a.gates = computeGates(a, s, maxCold, status, reasons);
  a.requiresApproval = a.gates.some((g) => g.fired);
  const cited = model ? model.citations.length : citations.length;
  const groundedness = { score: cited ? round2((cited - dropped.length) / cited) : 0, valid: model ? modelValid.length : citations.length, dropped };
  const verdict: SafetyVerdict = { status, reasons, piiRedacted: p.pii, injection: { detected: p.injection.length > 0, matches: p.injection }, groundedness };

  const needsText = incident.needs.map((n) => `${fmt(n.qty)} ${itemInText(n.item)}`).join(", ") || "no items listed";
  const fired = a.gates.filter((g) => g.fired);
  const skip = (on: boolean) => (on ? "pass" as const : "skipped" as const);
  const trace: TraceStep[] = [
    { agent: "triage", name: "Triage Sentinel", source: "Rule", input: p.redactedText.slice(0, 280), latencyMs: p.timings.triage, confidence: a.confidence,
      citations: triageDocs, verdict: skip(s.agents.triage), memoryApplied: [],
      output: [`Severity = 0.35×${a.severityInputs.medical} + 0.25×${a.severityInputs.exposure} + 0.20×${a.severityInputs.access} + 0.20×${a.severityInputs.vulnerability} = ${a.severity} (${a.priority})`, `Location: ${incident.upazila}, ${incident.district}`, `Signals: ${core.signals.join("; ") || "none extracted"}`] },
    { agent: "stock", name: "Stock & SOP Verifier", source: "Rule", input: `Check ${needsText} for ${incident.upazila}`, latencyMs: p.timings.stock, confidence: a.confidence,
      citations: [...new Set([...p.citations.map((c) => c.docId), ...stockDocs])], verdict: !s.agents.stock ? "skipped" : a.duplicateOf ? "blocked" : core.singleSignal ? "review" : "pass", memoryApplied: a.memoryApplied,
      output: [...core.stockNotes, a.overlapPct ? `Highest overlap within 12h: ${a.overlapPct}%${a.duplicateOf ? ` with ${a.duplicateOf}` : ""}` : "No overlapping report within 12h", `Independent signals: ${incident.signals.length} (${incident.signals.join(", ") || "none"})`] },
    { agent: "dispatch", name: "Corridor & Dispatch Optimizer", source: "Rule", input: `Rank corridors into ${incident.upazila}${cold ? ` with a ${s.coldMaxHours}h cold-chain limit` : ""}`, latencyMs: p.timings.dispatch, confidence: a.confidence,
      citations: dispatchDocs, verdict: !s.agents.dispatch ? "skipped" : a.quarantined ? "blocked" : a.corridorId ? "pass" : "review", memoryApplied: [],
      output: [...a.corridorOptions.map((o) => `${o.corridorId} from ${o.siteId}, ${o.transitH}h: ${o.decision}. ${o.reason}`), a.rulePlan] },
    { agent: "commander", name: "Pulse Commander", source: model ? "Model" : "Rule", input: model ? "Redacted report, rule plan, cited documents and pinned memory" : engineNote, latencyMs: modelMs, confidence: a.confidence,
      citations: model ? modelValid : citations.map((c) => c.docId), verdict: "pass", memoryApplied: p.safeMemory,
      output: [a.summary, a.rationale, ...(model?.signals.length ? [`Model signals: ${model.signals.join("; ")}`] : [])].filter(Boolean) },
    { agent: "guardian", name: "Guardian (Responsible AI)", source: "Rule", input: "Redaction proof, injection shield, groundedness, confidence, approval gate", latencyMs: p.timings.guard + (nowMs() - t0), confidence: a.confidence,
      citations: guardDocs, verdict: status, memoryApplied: [],
      output: [`PII removed before the model call: ${p.pii.total} (${Object.entries(p.pii.byType).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(", ") || "none found"})`,
        `Injection shield: ${p.injection.length ? p.injection.join(", ") : "clear"}`, `Groundedness: ${Math.round(groundedness.score * 100)}%${dropped.length ? `, dropped ${dropped.join(", ")}` : ""}`,
        fired.length ? `Human approval required: ${fired.map((g) => g.label).join("; ")}` : "No gate fired: auto-release allowed", ...reasons] },
  ];

  const engine = model ? "live" as const : "fallback" as const;
  const mk = (agent: AuditEntry["agent"], action: string, v: AuditEntry["verdict"], detail: string): AuditEntry => ({
    id: `AUD-${Math.floor(performance.timeOrigin + nowMs()).toString(36)}-${Math.random().toString(36).slice(2, 7)}`.toUpperCase(), at: new Date().toISOString(),
    actor: "FloodPulse agents", role: "system", agent, action, target: incident.id, district: incident.district, verdict: v, detail: redactPii(detail, []).text,
  });
  const auditEntries = [mk("commander", "Agent run", status, `${engine === "live" ? `Live model (${MODEL_ID})` : "Fallback engine"}: ${a.rulePlan} Severity ${a.severity}, confidence ${a.confidence.toFixed(2)}, cites ${citations.map((c) => c.docId).join(", ") || "none"}.`)];
  if (p.pii.total) auditEntries.push(mk("guardian", "PII redaction", "pass", `${p.pii.total} identifiers removed before the model call.`));
  if (p.injection.length) auditEntries.push(mk("guardian", "Injection blocked", "blocked", `Shield matched: ${p.injection.join(", ")}. Model call skipped.`));
  auditEntries.push(mk("guardian", a.requiresApproval ? "Approval gate" : "Auto-release", a.requiresApproval ? ((status as string) === "blocked" ? "blocked" : "review") : "pass",
    a.requiresApproval ? `Sent to a person: ${fired.map((g) => g.label).join("; ")}.` : "No gate fired."));

  return { answer: a, trace, citations, safetyVerdict: verdict, auditEntries, engine, engineNote, totalMs: nowMs() - p.startedAt };
}

export function runEngine(req: RunRequest, note = "Rule engine only"): RunResponse {
  return finish(prepare(req), null, 0, note);
}

function blankIncident(text: string): Incident {
  return { id: "AD-HOC", title: "Ad hoc report", upazila: "Unspecified", district: "Unspecified", node: "unspecified", text, needs: [], headcount: 0,
    status: "new", verification: "unverified", signals: ["Direct input"], reportedAt: new Date().toISOString() };
}
