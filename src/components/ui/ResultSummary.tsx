"use client";
import { useStore } from "@/lib/store";
import { ITEMS } from "@/lib/ai/engine";
import { bdt, num } from "@/lib/format";
import type { RunResponse } from "@/types/domain";
import { Badge, EngineBadge, PriorityBadge, VerdictBadge } from "./Badges";

/** The answer card: rule plan, written recommendation, gates and citations. */
export function ResultSummary({ result }: { result: RunResponse }) {
  const { mask } = useStore();
  const a = result.answer;
  const fired = a.gates.filter((g) => g.fired);
  return (
    <section className="card space-y-4 p-5" aria-label="Agent result" data-testid="result">
      <div className="flex flex-wrap items-center gap-2">
        <PriorityBadge priority={a.priority} score={a.severity} /><VerdictBadge verdict={result.safetyVerdict.status} /><EngineBadge engine={result.engine} />
      </div>
      <p className="text-base font-semibold leading-snug">{a.rulePlan}</p>
      {a.summary !== a.rulePlan && <p className="text-sm leading-relaxed text-slate-800">{mask(a.summary)}</p>}
      {a.rationale && <p className="text-sm leading-relaxed text-slate-600">{mask(a.rationale)}</p>}
      {a.allocations.length > 0 && (
        <div className="overflow-x-auto"><table className="w-full"><thead><tr className="border-b border-slate-200"><th className="th">Source</th><th className="th">Item</th><th className="th text-right">Quantity</th><th className="th">Corridor</th><th className="th text-right">Transit</th></tr></thead>
          <tbody>{a.allocations.map((x) => <tr key={x.siteId + x.item} className="border-b border-slate-100"><td className="td">{x.siteId}</td><td className="td">{ITEMS[x.item].name}</td><td className="td text-right tabular-nums">{num(x.qty)}</td><td className="td">{x.corridorIds.join(", ")}</td><td className="td text-right tabular-nums">{x.transitH}h</td></tr>)}</tbody></table></div>
      )}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[["Value", bdt(a.valueBdt)], ["Confidence", a.confidence.toFixed(2)], ["PII removed", String(result.safetyVerdict.piiRedacted.total)], ["Grounded", `${Math.round(result.safetyVerdict.groundedness.score * 100)}%`]].map(([k, v]) => <div key={k}><dt className="text-xs text-slate-600">{k}</dt><dd className="font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      <GateList result={result} />
      {fired.length === 0 && <p className="text-sm text-river-800">No gate fired. The shipment can be released without waiting.</p>}
      <div className="flex flex-wrap items-center gap-2" data-testid="citations"><span className="text-xs text-slate-600">Cited</span>{result.citations.map((c) => <Badge key={c.docId}>{c.docId}</Badge>)}{!result.citations.length && <span className="text-xs text-slate-600">no document</span>}</div>
    </section>
  );
}
export function GateList({ result }: { result: RunResponse }) {
  return (
    <ul className="space-y-1.5" aria-label="Approval gates">
      {result.answer.gates.map((g) => (
        <li key={g.id} className={`flex flex-wrap items-baseline justify-between gap-x-4 rounded-md px-3 py-1.5 text-sm ${g.fired ? "bg-amber-50 text-amber-950" : "bg-slate-50 text-slate-600"}`}>
          <span><strong className="font-semibold">{g.fired ? "Fired: " : "Clear: "}</strong>{g.label}</span><span className="text-xs">{g.detail}</span>
        </li>
      ))}
    </ul>
  );
}
