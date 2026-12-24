/** Locale-free formatting so server and browser render the same string. Times are shown in Dhaka (UTC+6). */
const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n: number) => String(n).padStart(2, "0");
export const num = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const bdt = (n: number) => `BDT ${num(n)}`;
export function fmtDate(iso: string) {
  const d = new Date(Date.parse(iso) + 6 * 3600000);
  return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function fmtTime(iso: string) {
  const d = new Date(Date.parse(iso) + 6 * 3600000);
  return `${d.getUTCDate()} ${M[d.getUTCMonth()]}, ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}
export const ms = (v: number | null) => (v === null ? "not timed (seed)" : v < 10 ? `${v.toFixed(2)} ms` : `${num(v)} ms`);
