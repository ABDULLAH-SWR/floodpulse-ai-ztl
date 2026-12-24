import type { AuditEntry } from "@/types/domain";

export const GENESIS = "0".repeat(64);
async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function hashEntry(e: AuditEntry, prevHash: string): Promise<string> {
  return sha256(JSON.stringify([prevHash, e.id, e.at, e.actor, e.role, e.agent, e.action, e.target, e.district, e.verdict, e.detail]));
}
/** Seal entries that follow `prev`. Oldest first. */
export async function seal(entries: AuditEntry[], prev: string): Promise<AuditEntry[]> {
  const out: AuditEntry[] = [];
  for (const e of entries) { const hash = await hashEntry(e, prev); out.push({ ...e, prevHash: prev, hash }); prev = hash; }
  return out;
}
export interface ChainResult { ok: boolean; checked: number; brokenAt: string | null }
export async function verifyChain(entries: AuditEntry[]): Promise<ChainResult> {
  let prev = GENESIS;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.prevHash !== prev || e.hash !== (await hashEntry(e, prev))) return { ok: false, checked: i, brokenAt: e.id };
    prev = e.hash;
  }
  return { ok: true, checked: entries.length, brokenAt: null };
}
