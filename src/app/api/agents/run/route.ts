import { NextResponse } from "next/server";
import { runPipeline } from "@/lib/ai/run";
import { parseRunRequest } from "@/lib/ai/validate";

export const maxDuration = 30;

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body is not valid JSON." }, { status: 400 }); }
  const parsed = parseRunRequest(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  return NextResponse.json(await runPipeline(parsed.req), { headers: { "cache-control": "no-store" } });
}
