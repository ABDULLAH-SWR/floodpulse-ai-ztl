"use client";
import { useStore, type Permission } from "@/lib/store";

/** Explains a disabled control and offers the role that can use it. */
export function RoleNotice({ need }: { need: Permission }) {
  const { can, setRole, persona } = useStore();
  if (can(need)) return null;
  const role = need === "approve" ? "admin" : "user";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700">
      <span>{persona.title} is not allowed to do this here. {role === "admin" ? "Only the Operations Admin can." : "Auditors are read-only."}</span>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setRole(role)}>Switch to {role === "admin" ? "Operations Admin" : "End User"}</button>
    </div>
  );
}
