// The round's pictures as SVG markup: the raster (every stroke over the beats) and the Grundbeat's ruler.
import type { Plan } from "../core/plan";
import { TOL_MS } from "../core/plan";
import type { Ref } from "../core/score";
import { t } from "./i18n";

const RANGE = 80; // ms shown above and below the click
const H = 280;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v))}`;
const fill = (c: string, o = 1) => `style="fill:var(${c});opacity:${o}"`;
const line = (c: string, w = 1, more = "") => `style="fill:none;stroke:var(${c});stroke-width:${w};${more}"`;

export function rasterSvg(o: { width: number; plan: Plan; offs: (number | null)[]; ref: Ref; reveal: boolean; reentries?: { i: number; v: number | null }[] }): string {
  const D = t().draw, W = Math.max(320, o.width || 900), B = o.plan.beats, n = B.length;
  const L = 44, R = 70, T = 14, BOT = 26, pw = W - L - R, ph = H - T - BOT, hb = pw / n / 2;
  const x = (i: number) => L + ((i + 0.5) / n) * pw;
  const y = (v: number) => T + ((RANGE - Math.max(-RANGE, Math.min(RANGE, v))) / (2 * RANGE)) * ph;
  let s = "";
  for (let i = 0; i < n; i++) {
    if (B[i].click || (i > 0 && !B[i - 1].click)) continue;
    let j = i;
    while (j + 1 < n && !B[j + 1].click) j++;
    s += `<rect x="${x(i) - hb}" y="${T}" width="${x(j) - x(i) + 2 * hb}" height="${ph}" ${fill("--raised", 0.7)}/>`;
  }
  for (const v of [-RANGE, -40, 40, RANGE]) s += `<line x1="${L}" x2="${L + pw}" y1="${y(v)}" y2="${y(v)}" ${line("--line")}/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${signed(v)}</text>`;
  s += `<rect x="${L}" y="${y(o.ref.mean + o.ref.sd)}" width="${pw}" height="${y(o.ref.mean - o.ref.sd) - y(o.ref.mean + o.ref.sd)}" ${fill("--band")}/>`;
  s += `<line x1="${L}" x2="${L + pw}" y1="${y(o.ref.mean)}" y2="${y(o.ref.mean)}" ${line("--accent", 1.5)}/><line x1="${L}" x2="${L + pw}" y1="${y(0)}" y2="${y(0)}" ${line("--text2", 1, "stroke-dasharray:3 3")}/>`;
  s += `<text x="${L + pw + 8}" y="${y(0) + 4}" class="lbl">${D.click}</text><text x="${L + pw + 8}" y="${y(o.ref.mean) + (Math.abs(o.ref.mean) < 8 ? 16 : 4)}" class="lbl" style="fill:var(--accent)">${D.ref}</text>`;
  s += `<text x="${L + pw + 8}" y="${T + 10}" class="lbl">${D.late}</text><text x="${L + pw + 8}" y="${T + ph - 2}" class="lbl">${D.early}</text>`;
  const every = Math.ceil(((n / 4) * 24) / pw); // a bar number needs about 24 px
  for (const b of B) if (b.k === 0 && (b.bar - 1) % every === 0) s += `<text x="${x(b.i) - hb}" y="${H - 8}">${b.bar}</text>`;
  if (o.reveal) {
    // the drift through each pause: a line through its bars' means
    for (let i = 0; i < n; i++) {
      if (B[i].click || (i > 0 && !B[i - 1].click)) continue;
      const pts: string[] = [];
      for (let j = i; j < n && !B[j].click; j += 4) {
        const bar = B.slice(j, j + 4).flatMap((b) => (b.click || o.offs[b.i] === null ? [] : [{ i: b.i, v: o.offs[b.i]! }]));
        if (bar.length) pts.push(`${x(bar.reduce((a, q) => a + q.i, 0) / bar.length)},${y(bar.reduce((a, q) => a + q.v, 0) / bar.length)}`);
      }
      if (pts.length > 1) s += `<polyline points="${pts.join(" ")}" ${line("--accent", 2, "opacity:.8")}/>`;
    }
  }
  B.forEach((b, i) => {
    const v = o.offs[i];
    if (v === null || v === undefined || (!o.reveal && !b.click)) return;
    s += `<circle cx="${x(i)}" cy="${y(v)}" r="3" ${fill(b.click ? "--text2" : "--accent")}/>`;
  });
  if (o.reveal)
    for (const re of o.reentries ?? []) {
      const v = o.offs[re.i];
      if (re.v === null || v === null || v === undefined) continue;
      s += `<circle cx="${x(re.i)}" cy="${y(v)}" r="7" ${line(Math.abs(re.v) <= TOL_MS.value ? "--ok" : "--bad", 2)}/>`;
      s += `<text x="${x(re.i)}" y="${y(v) + (v > 40 ? 22 : -12)}" text-anchor="middle" class="re">${signed(re.v)}</text>`;
    }
  return `<svg class="tm-raster" viewBox="0 0 ${W} ${H}" role="img" aria-label="${D.raster}">${s}</svg>`;
}

/** Where the strokes lie, early to late: every stroke a tick, the position and its spread. */
export function rulerSvg(o: { width: number; offs: (number | null)[]; ref: Ref }): string {
  const D = t().draw, W = Math.max(320, o.width || 900), RH = 130, L = 44, pw = W - L - 70, RG = 60, y0 = 84;
  const x = (v: number) => L + ((Math.max(-RG, Math.min(RG, v)) + RG) / (2 * RG)) * pw;
  let s = "";
  for (let v = -RG; v <= RG; v += 20) s += `<line x1="${x(v)}" x2="${x(v)}" y1="${y0}" y2="${y0 + 6}" ${line("--line-strong")}/><text x="${x(v)}" y="${y0 + 22}" text-anchor="middle">${signed(v)}</text>`;
  s += `<line x1="${L}" x2="${L + pw}" y1="${y0}" y2="${y0}" ${line("--line-strong")}/><text x="${L}" y="${y0 + 40}" class="lbl">${D.earlyWord}</text><text x="${L + pw}" y="${y0 + 40}" text-anchor="end" class="lbl">${D.lateWord}</text>`;
  s += `<rect x="${x(o.ref.mean - o.ref.sd)}" y="${y0 - 34}" width="${x(o.ref.mean + o.ref.sd) - x(o.ref.mean - o.ref.sd)}" height="26" rx="4" ${fill("--band")}/>`;
  for (const v of o.offs) if (v !== null) s += `<line data-tick x1="${x(v)}" x2="${x(v)}" y1="${y0 - 30}" y2="${y0 - 12}" ${line("--text2", 1.5, "opacity:.55")}/>`;
  s += `<line x1="${x(o.ref.mean)}" x2="${x(o.ref.mean)}" y1="${y0 - 40}" y2="${y0}" ${line("--accent", 2.5)}/>`;
  s += `<line x1="${x(0)}" x2="${x(0)}" y1="${y0 - 52}" y2="${y0}" ${line("--text2", 1, "stroke-dasharray:3 3")}/><text x="${x(0) + 6}" y="${y0 - 44}" class="lbl">${D.click}</text>`;
  s += `<text x="${x(o.ref.mean)}" y="${y0 - 48}" text-anchor="${o.ref.mean < 0 ? "end" : "start"}" class="big">${t().lage(o.ref.mean)} <tspan class="lbl">±${Math.round(o.ref.sd)} ms</tspan></text>`;
  return `<svg class="tm-ruler" viewBox="0 0 ${W} ${RH}" role="img" aria-label="${D.ruler}">${s}</svg>`;
}
