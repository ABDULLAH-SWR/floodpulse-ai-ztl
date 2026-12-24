import type { RunRequest, RunResponse } from "@/types/domain";
import { finish, MODEL_ID, prepare } from "./engine";
import { callGemini } from "./gemini";

/** redact -> shield -> retrieve -> plan -> one model call -> validate. Server only. */
export async function runPipeline(req: RunRequest): Promise<RunResponse> {
  const p = prepare(req);
  if (p.injection.length) return finish(p, null, 0, "Injection blocked, model call skipped");
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return finish(p, null, 0, "No model key configured");
  const t = performance.now();
  const r = await callGemini(p, key);
  const ms = performance.now() - t;
  return r.ok ? finish(p, r.output, ms, `Live model ${MODEL_ID}`) : finish(p, null, ms, r.reason);
}
