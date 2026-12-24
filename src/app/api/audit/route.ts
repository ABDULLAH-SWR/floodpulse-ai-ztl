import { NextResponse } from "next/server";
import { verifyChain } from "@/lib/chain";
import type { AuditEntry } from "@/types/domain";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const isEntry = (e: unknown): e is AuditEntry => !!e && typeof e === "object" && typeof (e as AuditEntry).id === "string";

export function GET() {
  return NextResponse.json({ usage: "POST { entries: AuditEntry[] } with at most 500 entries, oldest first, to verify the hash chain.", stored: "Nothing. This route is stateless." });
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return bad("Request body is not valid JSON."); }
  const entries = body && typeof body === "object" ? (body as { entries?: unknown }).entries : undefined;
  if (!Array.isArray(entries) || entries.length > 500 || !entries.every(isEntry)) return bad("entries must be an array of at most 500 audit entries, each with a string id.");
  return NextResponse.json(await verifyChain(entries));
}
