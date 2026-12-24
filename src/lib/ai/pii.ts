/**
 * PII redaction. Always on for anything that leaves for the model.
 * UI toggles only change on-screen masking; they never reach this file.
 */
export type PiiType = "PHONE" | "NID" | "EMAIL" | "GPS" | "NAME";
export interface PiiMatch { type: PiiType; value: string }
export interface PiiResult { text: string; matches: PiiMatch[]; counts: Record<PiiType, number>; total: number }

const D = "[0-9\\u09E6-\\u09EF]";
const NOT_DIGIT_BEFORE = "(?<![0-9\\u09E6-\\u09EF])";
const NOT_DIGIT_AFTER = "(?![0-9\\u09E6-\\u09EF])";

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const GPS = new RegExp(
  `${NOT_DIGIT_BEFORE}${D}{1,2}\\.${D}{3,}\\s*°?\\s*[NS]?\\s*[,;/ ]\\s*${D}{2,3}\\.${D}{3,}\\s*°?\\s*[EW]?`, "g");
const PHONE = new RegExp(
  `${NOT_DIGIT_BEFORE}(?:\\+?(?:88|\\u09EE\\u09EE)[ -]?)?[0\\u09E6][ -]?[1\\u09E7][ -]?[3-9\\u09E9-\\u09EF](?:[ -]?${D}){8}${NOT_DIGIT_AFTER}`, "g");
const NID = new RegExp(`${NOT_DIGIT_BEFORE}(?:${D}{17}|${D}{13}|${D}{10})${NOT_DIGIT_AFTER}`, "g");
const NID_SPACED = new RegExp(`((?:NID|nid|Nid|এনআইডি)(?:\\s*(?:no\\.?|number|নং|নম্বর))?\\s*[:#-]?\\s*)(${D}(?:[ -]?${D}){9,16})${NOT_DIGIT_AFTER}`, "g");

// Clinical and logistics acronyms that may follow a cue but are not names.
const NOT_NAME = "(?!(?:ORS|AWD|NID|IV|SOP|INC|REQ|COR|MEM|BDT|GPS|UHC|The|Is|Has|Was|Needs|With|And|In|At|On|From)(?![A-Za-z]))";
const EN_WORD = `${NOT_NAME}[A-Z][A-Za-z'’]+`;
const EN_NAME = `${EN_WORD}(?:[ ]${EN_WORD}){0,2}`;
const HON = "(?:(?:Md|MD|Mst|Mrs|Mr|Ms|Most|Mosammat|Mohammad)\\.?[ ]+)";
const EN_CUED = new RegExp(`(?<![\\p{L}\\p{N}])((?:[Nn]ame|NAME|[Pp]atient|PATIENT)\\s*[:\\-]?\\s*(?:[Nn]ame\\s*[:\\-]?\\s*)?${HON}?|${HON})(${EN_NAME})`, "gu");
const EN_LOWER = /(?<![\p{L}\p{N}])([Nn]ame\s*:\s*)(\p{Ll}+(?: \p{Ll}+)?)/gu;
const BN = "[\\u0980-\\u09E5\\u09F0-\\u09FF]+";
const BN_CUED = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])((?:নাম|রোগীর নাম|রোগী)\\s*[:ঃ\\-]?\\s*(?:(?:মোঃ|মো:|মো\\.|মোছাঃ|মোসাঃ|মিসেস)\\s*)?|(?:মোঃ|মো:|মো\\.|মোছাঃ|মোসাঃ|মিসেস)\\s*)(${BN}(?:[ ]${BN})?)`, "gu");

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Redact PII. `knownNames` are structured names (for example a contact field) to remove even without a cue. */
export function redactPii(input: string, knownNames: string[] = []): PiiResult {
  const matches: PiiMatch[] = [];
  const names = new Set<string>();
  let text = input ?? "";
  const swap = (re: RegExp, type: PiiType) => {
    text = text.replace(re, (m) => { matches.push({ type, value: m }); return `[${type}]`; });
  };
  const swapCued = (re: RegExp, type: PiiType) => {
    text = text.replace(re, (_m, cue: string, value: string) => {
      matches.push({ type, value });
      if (type === "NAME") names.add(value);
      return `${cue}[${type}]`;
    });
  };

  swap(EMAIL, "EMAIL");
  swap(GPS, "GPS");
  swapCued(NID_SPACED, "NID");
  swap(PHONE, "PHONE");
  swap(NID, "NID");
  swapCued(EN_CUED, "NAME");
  swapCued(EN_LOWER, "NAME");
  swapCued(BN_CUED, "NAME");

  // Remove later mentions of the same person, including a first name used alone.
  for (const n of knownNames) if (n && n.trim().length > 2) names.add(n.trim());
  const variants = new Set<string>();
  names.forEach((n) => { variants.add(n); n.split(/\s+/).filter((w) => w.length >= 4).forEach((w) => variants.add(w)); });
  [...variants].sort((a, b) => b.length - a.length).forEach((v) => {
    swap(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}\\[])${esc(v)}(?![\\p{L}\\p{M}\\p{N}])`, "gu"), "NAME");
  });

  const counts: Record<PiiType, number> = { PHONE: 0, NID: 0, EMAIL: 0, GPS: 0, NAME: 0 };
  matches.forEach((m) => { counts[m.type] += 1; });
  return { text, matches, counts, total: matches.length };
}

/** On-screen masking helper. */
export function maskText(text: string, on: boolean, knownNames: string[] = []): string {
  return on ? redactPii(text, knownNames).text : text;
}
