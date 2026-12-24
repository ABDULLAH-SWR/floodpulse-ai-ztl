import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/showcase/CopyButton";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Prompt" };

const MAP: [string, string, string][] = [
  ["Report to dispatch workflow", "/app", "src/lib/ai/engine.ts"],
  ["Guided scenarios with real runs", "/demo-user", "/demo-admin"],
  ["Human approval gates", "/admin", "src/components/ui/ApprovalQueue.tsx"],
  ["Policy documents cited by runs", "/data", "src/lib/ai/engine.ts (retrieve)"],
  ["PII redaction and injection shield", "/security", "src/lib/ai/pii.ts"],
  ["Agent run API", "/docs", "src/app/api/agents/run/route.ts"],
  ["Hash-chained audit and public ledger", "/audit", "src/lib/chain.ts"],
  ["Architecture and failure modes", "/architecture", "src/app/architecture/page.tsx"],
  ["Slides", "/presentation", "/pitchdeck"],
  ["Governance notes", "/docs", "docs/GOVERNANCE.md"],
];
const cell = (v: string) => (/^\/[a-z-]*$/.test(v) ? <Link href={v} className="text-river-700 underline">{v}</Link> : <code className="break-all text-xs">{v}</code>);

export default function Page() {
  const prompt = readFileSync(join(process.cwd(), "master-prompt.txt"), "utf8");
  return (
    <div className="page space-y-6">
      <header>
        <h1 className="h1">Build prompt</h1>
        <p className="muted mt-2">The contents of master-prompt.txt, read at build time and shown without changes.</p>
      </header>
      <section className="card overflow-x-auto p-4" aria-labelledby="map-title">
        <h2 id="map-title" className="h2">Requirement to feature map</h2>
        <table className="mt-2 w-full">
          <thead><tr><th className="th">Requirement</th><th className="th">Where</th><th className="th">Also</th></tr></thead>
          <tbody className="divide-y divide-slate-200">{MAP.map(([r, a, b]) => <tr key={r}><td className="td">{r}</td><td className="td">{cell(a)}</td><td className="td">{cell(b)}</td></tr>)}</tbody>
        </table>
      </section>
      <CopyButton text={prompt} label="Copy prompt" />
      <pre data-testid="prompt-text" className="card whitespace-pre-wrap break-words p-4 font-mono text-xs leading-relaxed">{prompt}</pre>
    </div>
  );
}
