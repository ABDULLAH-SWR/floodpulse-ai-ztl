"use client";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { useStore } from "@/lib/store";

export function ToastHost() {
  const { toasts, dismissToast } = useStore();
  return (
    <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] flex flex-col items-end gap-2 sm:left-auto sm:w-96">
      {toasts.map((t) => {
        const Icon = t.tone === "ok" ? CircleCheck : t.tone === "warn" ? CircleAlert : Info;
        return (
          <div key={t.id} className="pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-sm text-white shadow-lg">
            <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${t.tone === "warn" ? "text-amber-300" : "text-river-200"}`} />
            <span className="min-w-0 flex-1 break-words">{t.text}</span>
            <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss message" className="text-slate-300 hover:text-white"><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}
