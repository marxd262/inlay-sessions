import { t } from "../shell/i18n";

/** Number in the current language's format ("1,42" / "1.42"). */
export const num = (n: number, digits: number) =>
  n.toLocaleString(t().locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** "+12" / "−3" / "±0": the sign of the rounded value, so −0.3 never reads "−0". */
export const signed = (x: number, digits = 0) => {
  const r = Math.round(x * 10 ** digits) / 10 ** digits;
  return (r > 0 ? "+" : r < 0 ? "−" : "±") + num(Math.abs(r), digits);
};
export const dbfs = (lin: number) => (lin > 0 ? 20 * Math.log10(lin) : -Infinity);
export const secs = (ms: number, digits = 2) => `${num(ms / 1000, digits)} s`;
/** A stored or imported string, shown as text inside HTML. */
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export const kbd = (k: string) => `<span class="kbd">${k}</span>`;

/** "24 min" / "1 h 4 min" */
export function durationText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}
