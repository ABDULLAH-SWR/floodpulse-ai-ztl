import { NextResponse } from "next/server";
import { runPipeline } from "@/lib/ai/run";
import { parseRunRequest } from "@/lib/ai/validate";
import type { RunResponse, WorkflowId } from "@/types/domain";

export const maxDuration = 30;

const IDS: WorkflowId[] = ["report-to-dispatch", "clinic-rebalance", "verify-quarantine"];

function steps(r: RunResponse) {
  const agents = r.trace.map((t) => ({ name: t.name, status: t.verdict, detail: t.output.join(" ") }));
  const a = r.answer;
  const decision = a.quarantined
    ? { name: "Release decision", status: "blocked", detail: "Quarantined for a person to review. No stock moves." }
    : a.requiresApproval
      ? { name: "Release decision", status: "review", detail: `Waiting for approval: ${a.gates.filter((g) => g.fired).map((g) => g.label).join(", ")}.` }
      : { name: "Release decision", status: "pass", detail: "No gate fired. Eligible for automatic release." };
  return [...agents, decision];
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body is not valid JSON." }, { status: 400 }); }
  const given = (body as { input?: { workflowId?: unknown } } | null)?.input;
  if (!given || typeof given !== "object") return NextResponse.json({ error: "Request body needs an input object." }, { status: 400 });
  const workflowId = given.workflowId ?? "report-to-dispatch";
  if (!IDS.includes(workflowId as WorkflowId)) return NextResponse.json({ error: `workflowId must be one of: ${IDS.join(", ")}.` }, { status: 400 });
  const parsed = parseRunRequest({ ...(body as object), input: { ...given, workflowId } });
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const result = await runPipeline(parsed.req);
  return NextResponse.json({ workflowId, steps: steps(result), result }, { headers: { "cache-control": "no-store" } });
}
