import type { Metadata } from "next";

export const metadata: Metadata = { title: "Architecture" };

const STEPS: [string, string][] = [
  ["Client store", "React context and localStorage"], ["API route", "POST /api/agents/run"], ["PII redaction", "Always on"],
  ["Injection shield", "Pattern checks"], ["Rule engine", "Scores, quantities, routes"], ["Gemini", "One call, 15s timeout"],
  ["Validator", "Parse, drop bad citations"], ["Human in the loop", "Five gates"], ["Audit", "SHA-256 hash chain"],
];
const STACK = [
  ["Next.js App Router and TypeScript", "Pages and API routes in one deployable unit, with shared types on both sides."],
  ["Pure rule engine", "The same code runs in the route and in the browser, so an offline client still gets a plan."],
  ["localStorage", "No database or accounts to set up for a demo. State stays in this browser."],
  ["One model call over fetch", "No SDK. The request and the parsing are easy to read and to test."],
  ["Tailwind, inline SVG, recharts", "Small interface layer with no map service or external images."],
];
const API = [
  ["/api/agents/run", "POST", "Input, KB documents, pinned memory and settings", "Answer, trace, citations, safety verdict, audit entries, engine"],
  ["/api/health", "GET", "None", "ok, version, geminiConfigured"],
  ["/api/workflows/execute", "POST", "Same payload as an agent run", "workflowId, steps and the full run result"],
  ["/api/knowledge", "GET, POST", "POST: query and policy documents", "Seed documents, or documents ranked for the query"],
  ["/api/audit", "GET, POST", "POST: up to 500 audit entries", "Usage note, or the hash chain verification result"],
];
const FAIL = [
  ["Missing key", "The rule engine answers alone. Fallback Mode badge."],
  ["Timeout after 15s", "Model call is aborted. Fallback answer with the reason in the engine note."],
  ["Rate limit", "HTTP 429 from the model gives a fallback answer."],
  ["Bad JSON", "Output is discarded and the fallback answer is used."],
  ["Injection in a report", "Model call is skipped, verdict is blocked and a person decides."],
  ["Offline browser", "The engine runs in the browser. Result is marked Fallback Mode."],
  ["Ungrounded citations", "Unknown document ids are dropped. No valid citation means review."],
];
const SPLIT = [
  ["Severity and priority", "Rule"], ["Quantities and donor sites", "Rule"], ["Corridor choice", "Rule"], ["Approval gates", "Rule"],
  ["Written recommendation and rationale", "Model"], ["Extra signals and citations", "Model, validated"],
  ["Confidence", "Rule. Model can lower it by at most 0.08"],
];

/** Vertical layout so the diagram stays readable at 375px. */
function Diagram() {
  return (
    <svg viewBox="0 0 340 620" className="mx-auto w-full max-w-md" role="img" aria-labelledby="arch-t arch-d">
      <title id="arch-t">Request path through FloodPulse AI</title>
      <desc id="arch-d">Client store, API route, PII redaction, injection shield, rule engine, Gemini, validator, human in the loop, audit. A blocked injection or a failed model call goes straight to the fallback engine answer.</desc>
      <defs><marker id="head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0f525a" /></marker></defs>
      {STEPS.map(([name, note], i) => (
        <g key={name}>
          <rect x="10" y={10 + i * 68} width="210" height="46" rx="8" fill="#ffffff" stroke="#0f525a" />
          <text x="115" y={29 + i * 68} textAnchor="middle" fontSize="13" fontWeight="600" fill="#0f172a">{name}</text>
          <text x="115" y={46 + i * 68} textAnchor="middle" fontSize="11" fill="#475569">{note}</text>
          {i < STEPS.length - 1 && <line x1="115" y1={56 + i * 68} x2="115" y2={76 + i * 68} stroke="#0f525a" strokeWidth="1.5" markerEnd="url(#head)" />}
        </g>
      ))}
      <g fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="5 4">
        <path d="M220 237 H275 V441 H222" markerEnd="url(#head)" />
        <path d="M220 373 H275" />
      </g>
      <g fontSize="11" fill="#334155" textAnchor="middle">
        <text x="280" y="212">Blocked</text><text x="280" y="226">injection</text>
        <text x="306" y="300">Fallback</text><text x="306" y="314">engine</text>
        <text x="280" y="462">Failed</text><text x="280" y="476">model call</text>
      </g>
    </svg>
  );
}

function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <section className="card min-w-0 overflow-x-auto p-4">
      <h2 className="h2">{title}</h2>
      <table className="mt-2 w-full">
        <thead><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-200">{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={head[i]} className="td">{c}</td>)}</tr>)}</tbody>
      </table>
    </section>
  );
}

export default function Page() {
  return (
    <div className="page space-y-6">
      <header>
        <h1 className="h1">Architecture</h1>
        <p className="muted mt-2">API routes hold no state. The browser sends what a run needs and stores what comes back.</p>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card min-w-0 p-4" aria-label="Diagram"><Diagram /></section>
        <Table title="Stack rationale" head={["Choice", "Why"]} rows={STACK} />
      </div>
      <Table title="API" head={["Route", "Method", "Receives", "Returns"]} rows={API} />
      <Table title="Failure modes" head={["Case", "Behaviour"]} rows={FAIL} />
      <Table title="Rule and model split" head={["Output", "Decided by"]} rows={SPLIT} />
    </div>
  );
}
