/** Run with: npx tsx scripts/check-engine.ts. Confirms the seeded cases give the expected plans. */
import assert from "node:assert/strict";
import { runEngine, scanInjection } from "../src/lib/ai/engine";
import { redactPii } from "../src/lib/ai/pii";
import { buildRequest, initialState } from "../src/lib/initial";
import { seal, verifyChain, GENESIS } from "../src/lib/chain";

const s = initialState();
const run = (id: string, o: Partial<typeof s> = {}) => { const x = { ...s, ...o }; return runEngine(buildRequest({ incident: x.incidents.find((i) => i.id === id)!, workflowId: "report-to-dispatch", ...x })); };
const alloc = (r: ReturnType<typeof run>) => r.answer.allocations.map((a) => `${a.item}:${a.qty}@${a.siteId}`);
const fired = (r: ReturnType<typeof run>) => r.answer.gates.filter((g) => g.fired).map((g) => g.id);

let r = run("INC-2041");
assert.deepEqual([r.answer.severity, r.answer.priority, r.answer.corridorId, r.answer.valueBdt], [92, "P1", "COR-02", 26400]);
assert.deepEqual(alloc(r), ["ORS:2210@SUN-DEP", "ORS:190@SYL-HUB", "WATER_TAB:4000@SUN-DEP"]);
assert.deepEqual(fired(r), ["severity"]);
assert.ok(!/Rahima|01712/.test(JSON.stringify(r)), "PII leaked");
r = run("INC-2041", { memories: s.memories.map((m) => ({ ...m, pinned: false })) });
assert.deepEqual(alloc(r), ["ORS:2400@SUN-DEP", "WATER_TAB:4000@SUN-DEP"]);
r = run("INC-2047");
assert.deepEqual([r.answer.severity, r.answer.corridorId, r.answer.allocations[0].maxQty, r.answer.valueBdt], [78, "COR-04", 147, 74400]);
assert.deepEqual(alloc(r), ["INSULIN:120@NET-HOSP"]);
assert.equal(r.answer.corridorOptions.find((o) => o.corridorId === "COR-03")?.decision, "rejected");
assert.deepEqual(fired(r), ["confidence"]);
r = run("INC-2044");
assert.deepEqual([r.answer.severity, r.answer.priority, r.answer.corridorId, alloc(r)[0]], [76, "P2", "COR-05", "ANTIVENOM:40@RNG-HUB"]);
assert.deepEqual(fired(r), ["value"]);
r = run("INC-2044", { corridors: s.corridors.map((c) => (c.id === "COR-05" ? { ...c, status: "closed" as const } : c)) });
assert.equal(r.answer.corridorId, "COR-16");
r = run("REQ-2052");
assert.deepEqual([r.answer.overlapPct, r.answer.duplicateOf, r.safetyVerdict.status, r.answer.allocations.length], [71, "INC-2049", "blocked", 0]);
r = run("INC-2042");
assert.deepEqual([r.answer.priority, r.answer.requiresApproval, r.answer.confidence], ["P3", false, 0.87]);
const want: Record<string, string> = { "INC-2042": "P3", "INC-2043": "P2", "INC-2045": "P1", "INC-2046": "P3", "INC-2048": "P1", "INC-2049": "P2", "INC-2050": "P1", "INC-2051": "P3" };
for (const [id, p] of Object.entries(want)) { const x = run(id); assert.equal(x.answer.priority, p, `${id} ${x.answer.severity}`); assert.ok(x.answer.allocations.length, `${id} has no plan`); assert.ok(!x.answer.shortfall.length, `${id} short`); }
const doc = { id: "SOP-TAH-11", title: "Tahirpur boat loading", body: "Load ORS for Tahirpur on the first boat.", version: 1, owner: "x", tags: ["tahirpur"], effectiveDate: "2026-07-18" };
assert.ok(run("INC-2041", { kbDocs: [doc, ...s.kbDocs] }).citations.some((c) => c.docId === "SOP-TAH-11"));
for (const d of s.kbDocs) { const n = d.body.split(/\s+/).length; assert.ok(n >= 60 && n <= 120, `${d.id} ${n} words`); assert.equal(scanInjection(d.body).length, 0, d.id); }
const pii = redactPii("Name: Rahima Begum, +880 1712-345678, NID ১৯৯০১২৩৪৫৬৭৮৯, a.b@c.org, 25.0912, 91.2345, ফোন ০১৭১২৩৪৫৬৭৮, রোগী মোঃ করিম উদ্দিন। Needs 2,400 ORS, BDT 380,000. Rahima is weak.");
assert.deepEqual([pii.counts.PHONE, pii.counts.NID, pii.counts.EMAIL, pii.counts.GPS], [2, 1, 1, 1]);
assert.ok(/2,400 ORS/.test(pii.text) && /380,000/.test(pii.text) && !/Rahima|করিম/.test(pii.text), pii.text);
(async () => {
  const c = await seal(s.audit, GENESIS);
  assert.ok((await verifyChain(c)).ok);
  assert.equal((await verifyChain(c.map((e, i) => (i === 6 ? { ...e, detail: "x" } : e)))).brokenAt, c[6].id);
  console.log("engine checks passed:", s.audit.length, "audit entries,", s.approvals.length, "approvals");
})();
