"use client";
import { useState, type FormEvent } from "react";
import { useStore } from "@/lib/store";
import { scanInjection } from "@/lib/ai/engine";
import type { KbDoc } from "@/types/domain";

/** Add or edit a policy. Remount with a `key` to load another document. */
export function KbDocForm({ doc, onSaved }: { doc?: KbDoc | null; onSaved?: (id: string) => void }) {
  const { saveKbDoc, state, can, setRole } = useStore();
  const [f, setF] = useState({ id: doc?.id ?? "", title: doc?.title ?? "", body: doc?.body ?? "", owner: doc?.owner ?? "Relief Operations", tags: doc?.tags.join(", ") ?? "", effectiveDate: doc?.effectiveDate ?? "2026-07-18" });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = f.id.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(id)) return setError("Use 3 to 40 letters, digits or hyphens for the ID, such as SOP-TAH-11.");
    if (!doc && state.kbDocs.some((d) => d.id === id)) return setError(`${id} already exists. Edit it from the table to create a new version.`);
    if (f.title.trim().length < 3) return setError("Give the policy a title.");
    if (f.body.trim().length < 20) return setError("Write at least 20 characters of policy text.");
    const hit = scanInjection(`${f.title} ${f.body}`);
    if (hit.length) return setError(`This text looks like an instruction to the model (${hit.join(", ")}). Reword it as a policy.`);
    setError("");
    saveKbDoc({ id, title: f.title.trim(), body: f.body.trim(), owner: f.owner.trim() || "Relief Operations", tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12), effectiveDate: f.effectiveDate });
    if (!doc) setF({ ...f, id: "", title: "", body: "", tags: "" });
    onSaved?.(id);
  };
  const allowed = can("editKb");
  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Policy form" data-testid="kb-form">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="kb-id">Policy ID</label><input id="kb-id" className="input" value={f.id} onChange={set("id")} disabled={!!doc} placeholder="SOP-TAH-11" /></div>
        <div><label className="label" htmlFor="kb-title">Title</label><input id="kb-title" className="input" value={f.title} onChange={set("title")} maxLength={120} placeholder="Tahirpur boat loading" /></div>
      </div>
      <div><label className="label" htmlFor="kb-body">Policy text</label><textarea id="kb-body" className="input min-h-32" value={f.body} onChange={set("body")} maxLength={3000} placeholder="Say when the rule applies, what to do, and who confirms it." /></div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="kb-owner">Owner</label><input id="kb-owner" className="input" value={f.owner} onChange={set("owner")} maxLength={80} /></div>
        <div><label className="label" htmlFor="kb-tags">Tags, separated by commas</label><input id="kb-tags" className="input" value={f.tags} onChange={set("tags")} placeholder="tahirpur, ors, boat" /></div>
        <div><label className="label" htmlFor="kb-date">In effect from</label><input id="kb-date" type="date" required className="input" value={f.effectiveDate} onChange={set("effectiveDate")} /></div>
      </div>
      {error && <p role="alert" className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950">{error}</p>}
      {allowed ? <button type="submit" className="btn-primary">{doc ? "Save new version" : "Add policy"}</button>
        : <div className="flex flex-wrap items-center gap-3"><span className="muted">Only the Operations Admin can change policies.</span><button type="button" className="btn-secondary btn-sm" onClick={() => setRole("admin")}>Switch to Operations Admin</button></div>}
    </form>
  );
}
