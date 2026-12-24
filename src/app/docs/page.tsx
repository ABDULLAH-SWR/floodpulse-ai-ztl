import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Docs" };

const NAV = [["start", "Quick start"], ["agents", "Agents"], ["gates", "Approval gates"], ["api", "API examples"], ["governance", "Governance"], ["limits", "Limitations"]];
const AGENTS = [
  ["Pulse Commander", "Run request", "Assembled answer and trace", "SOP-AUD-09"],
  ["Triage Sentinel", "Report text, headcount, severity inputs", "Severity, priority, signals", "SOP-TRI-01, SOP-AWD-02"],
  ["Stock and SOP Verifier", "Needs, sites, recent incidents, memory", "Allocatable stock, duplicate overlap", "SOP-STK-08, SOP-VER-06, SOP-SNK-10"],
  ["Corridor and Dispatch Optimizer", "Corridors, donors", "Allocations and corridor choice", "SOP-RTE-05, SOP-COLD-03"],
  ["Guardian", "Plan, model output, safety checks", "Verdict, gates, approval decision", "SOP-PII-07, SOP-HVA-04"],
];
const RUN = `curl -s -X POST http://localhost:3000/api/agents/run \\
  -H "content-type: application/json" \\
  -d '{
    "input": {
      "text": "Khaliajuri clinic has 8 insulin vials left. Needs 120 vials.",
      "workflowId": "clinic-rebalance",
      "context": {
        "incident": {
          "id": "INC-2047", "upazila": "Khaliajuri", "district": "Netrokona", "node": "khaliajuri",
          "destSiteId": "KHA-CLN", "needs": [{ "item": "INSULIN", "qty": 120 }], "headcount": 96,
          "inputs": { "medical": 85, "exposure": 55, "access": 90, "vulnerability": 82 },
          "signals": ["Clinic stock register", "Clinic in-charge call"],
          "verification": "verified", "reportedAt": "2026-07-18T02:45:00.000Z"
        },
        "sites": [{ "id": "NET-HOSP", "name": "Netrokona Hospital Store", "node": "netrokona",
          "stock": [{ "item": "INSULIN", "qty": 210, "dailyUse": 9 }] }],
        "corridors": [{ "id": "COR-04", "name": "Netrokona-Madan-Khaliajuri", "from": "netrokona",
          "to": "khaliajuri", "status": "open", "transitH": 4.5, "reliability": 0.84, "statusAgeH": 2 }],
        "recentIncidents": []
      }
    },
    "kbDocs": [{ "id": "SOP-COLD-03", "title": "Cold Chain 2-8C", "body": "Insulin transit must not exceed 6 hours." }],
    "pinnedMemory": [],
    "settings": { "confidenceThreshold": 0.78 }
  }'`;
const SHAPE = `{
  "answer": { "summary": "...", "severity": 78, "priority": "P2", "allocations": [ ... ],
    "corridorId": "COR-04", "valueBdt": 74400, "gates": [ ... ], "requiresApproval": true or false,
    "confidence": 0.0 to 1.0 },
  "trace": [ ... ], "citations": [ ... ],
  "safetyVerdict": { "status": "pass" | "review" | "blocked", "reasons": [ ... ],
    "piiRedacted": { ... }, "injection": { ... }, "groundedness": { ... } },
  "auditEntries": [ ... ], "engine": "live" | "fallback", "engineNote": "...", "totalMs": 0
}`;
const HEALTH = `curl -s http://localhost:3000/api/health
{ "ok": true, "version": "0.1.0", "geminiConfigured": false }`;
const ERRORS = `HTTP 400 { "error": "Request body is not valid JSON." }
HTTP 400 { "error": "\`input.text\` must be 4,000 characters or fewer." }
HTTP 400 { "error": "\`kbDocs\` must hold 40 documents or fewer." }`;

const Code = ({ children }: { children: string }) => <pre className="mt-3 max-w-full overflow-x-auto rounded-lg bg-slate-900 p-4 text-xs text-slate-50" tabIndex={0}>{children}</pre>;
const Sec = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => <section id={id} className="card min-w-0 scroll-mt-24 p-4 sm:p-6"><h2 className="h2">{title}</h2>{children}</section>;
const List = ({ items }: { items: string[] }) => <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{items.map((x) => <li key={x}>{x}</li>)}</ul>;

export default function Page() {
  return (
    <div className="page space-y-4">
      <h1 className="h1">Docs</h1>
      <nav aria-label="On this page" className="flex flex-wrap gap-2">{NAV.map(([id, l]) => <a key={id} href={`#${id}`} className="btn-secondary btn-sm">{l}</a>)}</nav>
      <Sec id="start" title="Quick start">
        <p className="muted mt-2">The model key is optional. Without GEMINI_API_KEY the rule engine answers in Fallback Mode. To use the model, put the key in .env.local.</p>
        <Code>{`npm install
npm run dev
# open http://localhost:3000
npx tsx scripts/check-engine.ts`}</Code>
      </Sec>
      <Sec id="agents" title="Agent reference">
        <div className="mt-2 overflow-x-auto">
          <table className="w-full">
            <thead><tr>{["Agent", "Inputs", "Outputs", "SOPs"].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-200">{AGENTS.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className="td">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </Sec>
      <Sec id="gates" title="Approval gates">
        <p className="muted mt-2">A run goes to the approval queue if any of these is true. The queue shows which fired.</p>
        <List items={["Severity 85 or higher.", "Value over BDT 250,000.", "Cold-chain transit over 6 hours.", "Confidence below the threshold: 0.78 by default, adjustable by an admin from 0.50 to 0.99.", "Guardian verdict is not pass."]} />
      </Sec>
      <Sec id="api" title="API examples">
        <p className="muted mt-2">Run an agent plan.</p>
        <Code>{RUN}</Code>
        <p className="muted mt-3">Response shape, abbreviated.</p>
        <Code>{SHAPE}</Code>
        <p className="muted mt-3">Health check.</p>
        <Code>{HEALTH}</Code>
        <p className="muted mt-3">Errors.</p>
        <Code>{ERRORS}</Code>
      </Sec>
      <Sec id="governance" title="Governance">
        <List items={["The engine is deterministic for scores, quantities, corridors and gates.", "The model writes only the recommendation, rationale, signals, confidence and citations. It can lower confidence by at most 0.08.", "PII is redacted before any model call. The header toggle changes only what is masked on screen.", "A detected injection skips the model.", "Residency, retention and zero-training controls are a Simulated Policy Control (Production Blueprint)."]} />
      </Sec>
      <Sec id="limits" title="Known limitations">
        <List items={["Roles are a client-side simulation. There is no authentication.", "State lives in this browser's localStorage and is not shared between devices.", "The audit chain is tamper-evident within one browser. It is not tamper-proof.", "PII detection is pattern based and may miss names that have no cue.", "All data is fictional. SOPs and ratios are not clinical or government guidance.", "No certification is claimed."]} />
      </Sec>
    </div>
  );
}
