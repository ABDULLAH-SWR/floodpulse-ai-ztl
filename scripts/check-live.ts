/** Run with: npx tsx scripts/check-live.ts http://localhost:3000. Checks the run API over HTTP.
 * Makes one model call by default (the Gemini free tier allows 5 a minute). Name incident ids after the URL to run others. */
import { buildRequest, initialState } from "../src/lib/initial";
import type { RunResponse } from "../src/types/domain";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const s = initialState();
const post = async (body: unknown) => {
  const t = performance.now();
  const res = await fetch(`${base}/api/agents/run`, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body), signal: AbortSignal.timeout(35000) });
  return { status: res.status, ms: Math.round(performance.now() - t), json: (await res.json()) as RunResponse & { error?: string } };
};
const req = (id: string) => buildRequest({ ...s, incident: s.incidents.find((i) => i.id === id)!, workflowId: "report-to-dispatch" });
async function main() {
  const ids = [...(process.argv.length > 3 ? process.argv.slice(3) : ["INC-2041"]), "REQ-2052"];
  const [runs, bad] = await Promise.all([
    Promise.all(ids.map((id) => post(req(id)))),
    Promise.all([post("{oops"), post({}), post({ ...req("INC-2041"), input: { ...req("INC-2041").input, text: "x".repeat(4001) } }), post({ ...req("INC-2041"), kbDocs: Array(41).fill(s.kbDocs[0]) })]),
  ]);
  let fail = 0;
  runs.forEach((r, i) => {
    const a = r.json.answer;
    const want = ids[i] === "REQ-2052" ? "fallback" : "live";
    if (r.status !== 200 || r.json.engine !== want) fail++;
    console.log(`${ids[i]} http=${r.status} ${r.ms}ms engine=${r.json.engine} (${r.json.engineNote}) conf=${a?.confidence} verdict=${r.json.safetyVerdict?.status} approval=${a?.requiresApproval} fired=${a?.gates.filter((g) => g.fired).map((g) => g.id)}\n   ${a?.rulePlan}\n   ${a?.summary}`);
    if (/Rahima|Shefali|01712-000|1990123456789/.test(JSON.stringify(r.json))) { fail++; console.log("   PII LEAK"); }
  });
  bad.forEach((r) => { if (r.status !== 400) fail++; console.log(`bad input: http=${r.status} ${r.json.error}`); });
  console.log(fail ? `FAILED ${fail}` : "live checks passed");
  process.exit(fail ? 1 : 0);
}
main();
