"use client";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { KbDoc } from "@/types/domain";
import { fmtDate } from "@/lib/format";
import { Badge } from "./Badges";

function Shell({ open, onClose, title, children, footer, side }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; side: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={`bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/50 ${side ? "fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-lg" : "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl"}`}>
      {open && (
        <div className={`flex flex-col ${side ? "h-full" : "max-h-[85dvh]"}`}>
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <h2 className="h2 min-w-0 break-words">{title}</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-600 hover:bg-slate-100"><X size={20} /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
type P = { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode };
export const Modal = (p: P) => <Shell {...p} side={false} />;
export const Drawer = (p: P) => <Shell {...p} side />;

export function DocDrawer({ doc, onClose }: { doc: KbDoc | null; onClose: () => void }) {
  return (
    <Drawer open={!!doc} onClose={onClose} title={doc ? `${doc.id}: ${doc.title}` : "Document"}>
      {doc && (
        <div className="space-y-4">
          <p className="muted">Version {doc.version} · {doc.owner} · in effect from {fmtDate(doc.effectiveDate)}</p>
          <p className="whitespace-pre-wrap leading-relaxed">{doc.body}</p>
          <div className="flex flex-wrap gap-2">{doc.tags.map((t) => <Badge key={t}>{t}</Badge>)}</div>
        </div>
      )}
    </Drawer>
  );
}
