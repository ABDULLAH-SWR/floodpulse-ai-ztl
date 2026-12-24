"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badges";
import { SlideDeck, type Slide } from "@/components/ui/SlideDeck";
import { OUTCOMES, PERSONAS } from "@/lib/seed";

const Lead = ({ children }: { children: ReactNode }) => <p className="max-w-3xl text-lg leading-relaxed text-slate-700 sm:text-xl">{children}</p>;
const Rows = ({ items }: { items: [ReactNode, ReactNode][] }) => (
  <dl className="mt-6 divide-y divide-slate-200 border-y border-slate-200">{items.map(([k, v], i) => <div key={i} className="grid gap-1 py-3.5 sm:grid-cols-[15rem_1fr] sm:gap-6"><dt className="font-semibold text-slate-900 sm:text-lg">{k}</dt><dd className="min-w-0 text-slate-700 sm:text-lg">{v}</dd></div>)}</dl>
);
const Flow = ({ steps }: { steps: string[] }) => (
  <ol className="mt-6 flex flex-wrap items-center gap-2">{steps.map((s, i) => <li key={s} className="flex items-center gap-2"><span className="rounded-lg border border-river-300 bg-river-50 px-3 py-2 text-sm font-medium text-river-900 sm:text-base">{s}</span>{i < steps.length - 1 && <ArrowRight size={16} aria-hidden className="text-river-600" />}</li>)}</ol>
);
const Go = ({ href, children }: { href: string; children: ReactNode }) => <Link href={href} className="font-medium text-river-700 underline underline-offset-4">{children}</Link>;
const A = () => <Badge>Assumption</Badge>;
const Est = ({ children }: { children: ReactNode }) => <span className="flex flex-wrap items-center gap-2"><span>{children}</span><A /></span>;
const Impact = () => (<>
  <Lead>These are simulated pilot targets. No field pilot has run yet.</Lead>
  <div className="mt-6 overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-slate-300 text-sm text-slate-600"><th className="py-2 pr-4 font-semibold">Measure</th><th className="py-2 pr-4 font-semibold">Today</th><th className="py-2 font-semibold">Target</th></tr></thead>
    <tbody>{OUTCOMES.map((o) => <tr key={o.label} className="border-b border-slate-200"><td className="py-3 pr-4 sm:text-lg">{o.label}</td><td className="py-3 pr-4 text-slate-600 sm:text-xl">{o.before}</td><td className="py-3 text-lg font-semibold text-river-800 sm:text-2xl">{o.after}</td></tr>)}</tbody></table></div>
</>);

const PRESENTATION: Slide[] = [
  { title: "Flood relief runs on reports nobody can check in time", content: <><Lead>In the monsoon, one coordinator reads calls, texts and paper registers, then decides who gets medicine.</Lead><Rows items={[["Duplicate reports", "The same village asks twice, from two phones, in two amounts."], ["Broken roads", "The usual road is under water and the ferry takes too long for insulin."], ["Wrong stock", "One clinic has eight insulin vials left while the hospital store has 210."], ["Unverified requests", "A text from a new number asks for 10,000 sachets and says to approve it now."]]} /></> },
  { title: "Three people need the same record", content: <><Rows items={PERSONAS.map((p) => [`${p.name}, ${p.title}`, <>{p.blurb}. {p.role === "user" ? "Needs a report turned into a shipment they can track." : p.role === "admin" ? "Needs one queue of risky decisions with the evidence attached." : "Needs to trace a shipment to its report, rule and approver, without citizen data."}</>])} /><p className="muted mt-4">These people are fictional. Switch between them in the header.</p></> },
  { title: "One path from report to audited dispatch", content: <><Flow steps={["Report", "Score", "Check stock", "Pick corridor", "Approve", "Ship", "Audit"]} /><Rows items={[["Report to dispatch", "A field report becomes a shipment with a timeline."], ["Clinic rebalance", "A short clinic is matched to a donor that stays above its 7-day floor."], ["Verify and publish", "A suspicious request is held, then released, merged or rejected with a reason."]]} /></> },
  { title: "Four agents, one commander", content: <Rows items={[["Triage Sentinel", "Scores severity from medical risk, exposure, access and vulnerability."], ["Stock and SOP Verifier", "Checks stock, safety floors, eligibility and duplicates."], ["Corridor and Dispatch Optimizer", "Drops closed corridors, ranks the rest, splits a shipment when one site falls short."], ["Guardian", "Redacts personal data, blocks injected instructions and applies five approval gates."], ["Pulse Commander", "Runs the four in order and writes the recommendation."]]} /> },
  { title: "Live demo path", content: <><Lead>About five minutes, in this order.</Lead><Rows items={[[<Go key="a" href="/demo-user">1. Field demo</Go>, "Run the Tahirpur surge. ORS splits 2,210 from Sunamganj and 190 from Sylhet."], [<Go key="b" href="/demo-admin">2. Admin demo</Go>, "Approve antivenom worth BDT 380,000, then close a corridor and watch the plan change."], [<Go key="c" href="/data">3. Data and policies</Go>, "Add a policy, run again and find it in the citations."], [<Go key="d" href="/audit">4. Audit</Go>, "Find the approval and verify the hash chain."]]} /></> },
  { title: "The model writes. Rules and people decide.", content: <Rows items={[["Fixed by rules", "Severity, quantities, corridors and gates."], ["Written by the model", "Recommendation, rationale and extra signals. It can lower confidence by at most 0.08 and never raise it."], ["Always on", "Redaction before every model call. It is pattern based and can miss a name with no cue."], ["Blocked", "Text that tries to give orders. The model call is skipped and a person reviews."], ["Simulated", "Residency, retention and zero-training controls."]]} /> },
  { title: "It still works when the model does not", content: <><Flow steps={["Browser store", "Redaction", "Shield", "Rule engine", "Model", "Validator", "Approval", "Audit"]} /><Rows items={[["No key, timeout or rate limit", "The rule engine answers alone and the badge says Fallback Mode."], ["No connection", "The same engine runs in the browser."], ["No server state", "Every API route is stateless. Data stays in this browser."]]} /><p className="mt-5"><Go href="/architecture">Open the full diagram</Go></p></> },
  { title: "What a pilot should prove", content: <Impact /> },
];

const PITCH: Slide[] = [
  { title: "FloodPulse AI", content: <><Lead>Scattered flood distress reports become verified, policy-checked, human-approved medical dispatches that anyone can audit.</Lead><Flow steps={["Report", "Verify", "Plan", "Approve", "Dispatch", "Audit"]} /><p className="mt-8"><Go href="/demo-user">Start with a live scenario</Go></p></> },
  { title: "Relief stock moves on guesswork", content: <Rows items={[["Too slow", <Est key="a">A coordinator spends hours joining reports, stock and road status by hand.</Est>], ["Too easy to double up", "Two requests for one village look like two emergencies."], ["Too hard to explain", "Months later, nobody can show why a shipment went where it did."]]} /> },
  { title: "Why now", content: <Rows items={[["Reports are already digital", <Est key="a">Field teams already send reports by phone and message.</Est>], ["Models read mixed text", <Est key="b">Current models can handle Bangla and English in one message.</Est>], ["Donors want proof", <Est key="c">Funders increasingly ask for a record of each dispatch.</Est>]]} /> },
  { title: "A dispatch desk that shows its reasons", content: <Rows items={[["One queue", "Risky decisions only, each with its evidence and the gates that fired."], ["Fixed rules", "Quantities and routes come from rules a reviewer can read."], ["Named approver", "Critical, costly, uncertain or suspicious cases wait for a person."], ["Open ledger", "Each decision is hash-chained and published without citizen data."]]} /> },
  { title: "See it run", content: <><Lead>Every scenario makes a real agent run with measured timings.</Lead><Rows items={[[<Go key="a" href="/demo-user">Field scenarios</Go>, "Diarrhoea surge, insulin shortage and a suspicious request."], [<Go key="b" href="/demo-admin">Admin scenarios</Go>, "High-value approval, corridor closure and a tighter confidence gate."], [<Go key="c" href="/audit">Audit trail</Go>, "Search it, export it and verify the chain."]]} /></> },
  { title: "Start where floods return every year", content: <Rows items={[["First users", <Est key="a">NGOs and district relief offices in flood-prone districts.</Est>], ["First pilot", <Est key="b">3 districts and about 10 organisations.</Est>], ["Next hazards", <Est key="c">Cyclone and landslide response with the same workflow.</Est>]]} /> },
  { title: "Business model", content: <Rows items={[["Organisations", <Est key="a">BDT 600,000 a year for each organisation.</Est>], ["Volunteer groups", <Est key="b">Free for community groups.</Est>], ["First season", <Est key="c">Paid for by grants while the pilot collects evidence.</Est>]]} /> },
  { title: "What makes it different", content: <Rows items={[["The model has no authority", "It cannot change a quantity, open a gate or release stock."], ["Works without the model", "The rule engine gives the same plan when the model is down."], ["Reasons, not scores", "Approvers see which rule fired and the stock before and after."], ["Audit from the first day", "The ledger is part of the product, not a later report."]]} /> },
  { title: "Roadmap", content: <Rows items={[["Months 1 to 3", <Est key="a">Sign-in, a server database and a Bangla interface.</Est>], ["Months 4 to 6", <Est key="b">SMS intake and one field pilot.</Est>], ["Months 7 to 12", <Est key="c">Independent security review and server-side audit anchoring.</Est>]]} /> },
  { title: "The ask", content: <Rows items={[["A partner", <Est key="a">One relief organisation for one monsoon season.</Est>], ["Funding", <Est key="b">BDT 4,500,000 for 12 months of work.</Est>], ["Reviewers", <Est key="c">Clinical and logistics experts to replace the illustrative SOPs.</Est>]]} /> },
];

export function PresentationDeck() {
  return <SlideDeck label="FloodPulse AI presentation" slides={PRESENTATION} />;
}
export function PitchDeck() {
  return <SlideDeck label="FloodPulse AI pitch deck" slides={PITCH} />;
}
