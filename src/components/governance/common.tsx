"use client";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { redactPii } from "@/lib/ai/pii";

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Masks free text for the screen and exports. Auditors are always masked. */
export function useSafeText() {
  const { state } = useStore();
  const names = state.incidents.flatMap((i) => (i.contact ? [i.contact.name] : []));
  const on = state.piiMask || state.role === "auditor";
  return (text: string) => (on ? redactPii(text, names).text : text);
}

export function RoleNotice({ text }: { text: string }) {
  const { setRole } = useStore();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm">
      <span>{text}</span>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setRole("admin")}>Switch to Operations Admin</button>
    </div>
  );
}

export function Toggle({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 disabled:cursor-not-allowed disabled:opacity-50 ${on ? "bg-river-600" : "bg-slate-300"}`}>
      <span className={`h-5 w-5 rounded-full bg-white transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

/** Saves on release, so one drag writes one audit entry. */
export function CommitSlider({ id, label, value, min, max, step, disabled, format, onCommit }: { id: string; label: string; value: number; min: number; max: number; step: number; disabled?: boolean; format: (v: number) => string; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}: <span className="tabular-nums">{format(draft ?? value)}</span></label>
      <input id={id} type="range" className="w-full accent-river-700" min={min} max={max} step={step} value={draft ?? value} disabled={disabled}
        onChange={(e) => setDraft(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </div>
  );
}
