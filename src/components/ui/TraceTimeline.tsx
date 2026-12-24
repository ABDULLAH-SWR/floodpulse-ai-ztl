"use client";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { ms } from "@/lib/format";
import type { KbDoc, RunResponse } from "@/types/domain";
import { Badge, EngineBadge, SourceTag, VerdictBadge } from "./Badges";
import { DocDrawer } from "./Overlay";

/** One expandable card per agent, with measured latency. */
export function TraceTimeline({ result, defaultOpen = 0 }: { result: RunResponse; defaultOpen?: number }) {
  const { state, mask } = useStore();
  const [doc, setDoc] = useState<KbDoc | null>(null);
  return (
    <section aria-label="Agent execution trace" data-testid="trace">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <EngineBadge engine={result.engine} />
        <span className="text-xs text-slate-600">{result.totalMs ? `${ms(result.totalMs)} in total` : "Seeded result, not timed"} · {result.engineNote}</span>
      </div>
      <ol className="space-y-2">
        {result.trace.map((t, i) => (
          <li key={t.agent}>
            <details open={i === defaultOpen} className="group card">
              <summary className="flex list-none items-start gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-river-50 text-xs font-semibold text-river-800">{i + 1}</span>
                <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
                  <span className="text-sm font-semibold">{t.name}</span>
                  <span className="flex flex-wrap items-center gap-2"><SourceTag source={t.source} /><VerdictBadge verdict={t.verdict} /><span className="font-mono text-xs text-slate-600">{ms(t.latencyMs)}</span></span>
                </span>
                <ChevronDown size={16} aria-hidden className="mt-1 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-3 border-t border-slate-100 px-4 py-3 text-sm">
                <div><p className="text-xs font-semibold text-slate-600">Input</p><p className="break-words text-slate-800">{mask(t.input)}</p></div>
                <div><p className="text-xs font-semibold text-slate-600">Output</p>
                  <ul className="list-disc space-y-1 break-words pl-4 text-slate-800">{t.output.map((o, k) => <li key={k}>{mask(o)}</li>)}</ul></div>
                {t.memoryApplied.length > 0 && <div><p className="text-xs font-semibold text-slate-600">Memory applied</p><ul className="space-y-1">{t.memoryApplied.map((m) => <li key={m} className="break-words rounded bg-river-50 px-2 py-1 text-river-900">{mask(m)}</li>)}</ul></div>}
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>Confidence {t.confidence.toFixed(2)}</Badge>
                  {t.citations.map((id) => {
                    const d = state.kbDocs.find((x) => x.id === id);
                    return <button key={id} type="button" disabled={!d} onClick={() => d && setDoc(d)} className="rounded-md border border-river-300 bg-white px-2 py-0.5 text-xs font-medium text-river-700 underline-offset-2 hover:underline disabled:text-slate-500">{id}</button>;
                  })}
                </div>
              </div>
            </details>
          </li>
        ))}
      </ol>
      <DocDrawer doc={doc} onClose={() => setDoc(null)} />
    </section>
  );
}
