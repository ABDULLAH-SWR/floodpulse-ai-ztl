import { NextResponse } from "next/server";
import { retrieve } from "@/lib/ai/engine";
import { KB_DOCS } from "@/lib/seed";
import type { KbDoc } from "@/types/domain";

const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
const isDoc = (d: unknown): d is KbDoc => {
  if (!d || typeof d !== "object") return false;
  const x = d as Record<string, unknown>;
  return [x.id, x.title, x.body].every((v) => typeof v === "string" && v.length <= 5000) && Array.isArray(x.tags) && x.tags.length <= 20 && x.tags.every((t) => typeof t === "string" && t.length <= 100);
};

export function GET() {
  return NextResponse.json({ docs: KB_DOCS });
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return bad("Request body is not valid JSON."); }
  const { query, kbDocs } = (body && typeof body === "object" ? body : {}) as { query?: unknown; kbDocs?: unknown };
  if (typeof query !== "string" || !query.trim() || query.length > 1000) return bad("query must be a string of 1 to 1000 characters.");
  if (!Array.isArray(kbDocs) || kbDocs.length > 40 || !kbDocs.every(isDoc)) return bad("kbDocs must be an array of at most 40 documents, each with string id, title, body and a tags array.");
  return NextResponse.json({ results: retrieve(query, kbDocs) });
}
