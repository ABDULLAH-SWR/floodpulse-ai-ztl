import { NextResponse } from "next/server";
import pkg from "../../../../package.json";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ ok: true, version: pkg.version, geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()) });
}
