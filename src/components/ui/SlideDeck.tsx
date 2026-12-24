"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

export interface Slide { title: string; content: ReactNode }
export function SlideDeck({ slides, label }: { slides: Slide[]; label: string }) {
  const [i, setI] = useState(0);
  const last = slides.length - 1;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest("input, textarea, select, dialog")) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); setI((v) => Math.min(last, v + 1)); }
      if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); setI((v) => Math.max(0, v - 1)); }
      if (e.key === "Home") setI(0);
      if (e.key === "End") setI(last);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [last]);
  return (
    <section aria-roledescription="slide deck" aria-label={label} data-testid="deck">
      <div className="card flex min-h-[28rem] flex-col p-6 sm:p-10 lg:min-h-[32rem]" aria-live="polite">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-4xl">{slides[i].title}</h2>
        <div className="mt-6 min-w-0 flex-1">{slides[i].content}</div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <button type="button" className="btn-secondary" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={16} aria-hidden /> Back</button>
        <div className="hidden flex-wrap justify-center gap-1 sm:flex">{slides.map((s, k) => <button key={s.title} type="button" aria-label={`Slide ${k + 1}: ${s.title}`} aria-current={k === i} onClick={() => setI(k)} className={`size-8 rounded-md text-xs font-medium ${k === i ? "bg-river-700 text-white" : "text-slate-700 hover:bg-slate-200"}`}>{k + 1}</button>)}</div>
        <span className="text-sm text-slate-600 sm:hidden">{i + 1} of {slides.length}</span>
        <button type="button" className="btn-primary" disabled={i === last} onClick={() => setI(i + 1)}>Next <ChevronRight size={16} aria-hidden /></button>
      </div>
      <p className="mt-2 text-center text-xs text-slate-600">Use the left and right arrow keys to move between slides.</p>
    </section>
  );
}
