// Results: one table per run (values × notes, each cell with its status) and one row per free-play note.
// Status is always icon + word or icon + value, never colour alone.
import type { Vibrato, VibratoOk } from "../../../shared/measure/analysis";
import { noteName } from "../../../shared/measure/notes";
import { mainIssue, type Attempt, type Check, type SlotResult } from "../exercises/grade";
import { esc, fmtRange, fmtValue, isUnverified, issueText, label, modeText, num, signed } from "./fmt";
import { t, tx } from "./i18n";

/** One line-icon family (NoteLearner): 16-unit grid, 1.5 stroke, current colour. */
const icon = (d: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICON = {
  pass: icon(`<path d="M3 8.5l3 3 7-7"/>`),
  near: icon(`<path d="M8 3v6M8 12.5v.5"/>`),
  miss: icon(`<path d="M4 4l8 8M12 4l-8 8"/>`),
};
type St = "pass" | "near" | "miss";
export const statusHtml = (s: St, text: string = t().status[s]) => `<span class="st ${s}">${ICON[s]}${text}</span>`;
export const unvTag = (source?: string) => (isUnverified(source) ? `<span class="unv" title="${esc(t().exercise.unvFoot)}"><span aria-hidden="true">*</span><span class="sr">${esc(t().exercise.unvFoot)}</span></span>` : "");
export const worst = (checks: Check[]): St => (checks.some((c) => c.status === "miss") ? "miss" : checks.some((c) => c.status === "near") ? "near" : "pass");

const vibOk = (v?: Vibrato) => (v?.status === "ok" ? (v as VibratoOk) : undefined);

/** Values without a target in this exercise, shown below the graded rows for information. */
function infoRows(results: SlotResult[], graded: Set<string>): [string, (r: SlotResult) => string][] {
  const M = t().metric, rows: [string, (r: SlotResult) => string][] = [];
  const v = (r: SlotResult) => vibOk(r.vibrato);
  const noVib = (r: SlotResult) => (r.vibrato?.status === "none" ? M.none : r.vibrato?.status === "few" ? M.few(r.vibrato.cycles) : "–");
  if (!graded.has("rateHz") && !graded.has("pulsesPerBeat")) rows.push([M.rateHz, (r) => (v(r) ? `${num(v(r)!.rateHz, 1)} Hz` : noVib(r))]);
  if (!graded.has("widthCents")) rows.push([M.widthCents, (r) => (v(r) ? `${num(v(r)!.widthCents)} c` : "–")]);
  rows.push([M.widthTrend, (r) => (v(r) ? `${num(v(r)!.widthStartCents)} → ${num(v(r)!.widthEndCents)} c` : "–")]);
  if (!graded.has("periodCV")) rows.push([M.periodCV, (r) => (v(r) ? `${num(v(r)!.periodCV * 100)} %` : "–")]);
  if (!graded.has("widthCV")) rows.push([M.widthCV, (r) => (v(r) ? `${num(v(r)!.widthCV * 100)} %` : "–")]);
  if (!graded.has("centerMode")) rows.push([M.centerMode, (r) => (v(r) ? modeText(v(r)!.centerMode) : "–")]);
  rows.push([M.offsets, (r) => (v(r) ? `${signed(v(r)!.troughOffsetCents)} / ${signed(v(r)!.peakOffsetCents)} / ${signed(v(r)!.centerCents)} c` : "–")]);
  if (results.some((r) => v(r)?.onsetMs !== undefined)) rows.push([M.onset, (r) => (v(r)?.onsetMs !== undefined ? `${num(v(r)!.onsetMs!)} ms` : "–")]);
  if (results.some((r) => r.straight) && !graded.has("straightMeanCents")) rows.push([M.straight, (r) => (r.straight ? M.straightVal(r.straight.meanCents, r.straight.stdCents) : "–")]);
  if (results.some((r) => r.bend?.holdStdCents !== undefined)) rows.push([M.holdStd, (r) => (r.bend?.holdStdCents !== undefined ? `${num(r.bend.holdStdCents, 1)} c` : "–")]);
  if (results.some((r) => r.stopMs !== undefined) && !graded.has("stopMs")) rows.push([M.stopMs, (r) => (r.stopMs !== undefined ? `${signed(r.stopMs)} ms` : "–")]);
  return rows;
}

/** The result of a run: headline, the main point, one table (values × notes), checks across notes, footnotes. */
export function attemptHtml(a: Attempt, bpm: number, nearMargin: number): string {
  const E = t().exercise, R = a.results;
  const all = [...R.flatMap((r) => r.checks.map((c) => ({ c, r: r as SlotResult | undefined }))), ...a.attemptChecks.map((c) => ({ c, r: undefined as SlotResult | undefined }))];
  const issue = mainIssue(all.map((x) => x.c));
  const issueR = issue ? all.find((x) => x.c === issue)?.r : undefined;
  const misses = all.filter((x) => x.c.status !== "pass").length;
  const issueLine = issue ? `${R.length > 1 && issueR ? `${E.table.tone(issueR.slot + 1)}: ` : ""}${issueText(issue, issueR)}` : t().issue.allIn;
  // rows: every graded key in the order it first appears; checks across notes (slot-bound) come last
  const keys: string[] = [], groupKeys: string[] = [];
  for (const r of R) for (const c of r.checks) {
    if (c.key === "found") continue;
    const list = c.slot !== undefined ? groupKeys : keys;
    if (!list.includes(c.key)) list.push(c.key);
  }
  const head = `<tr><th>${E.table.metric}</th><th>${E.table.target}</th>${R.map((r) => `<th class="tone">${E.table.tone(r.slot + 1)}${r.label ? `<br><span class="msg">${esc(tx(r.label))}</span>` : ""}</th>`).join("")}</tr>`;
  const cell = (r: SlotResult, key: string) => {
    if (!r.found) return `<td class="cell miss">${E.notFound}${ICON.miss}</td>`;
    const c = r.checks.find((x) => x.key === key);
    if (!c) return `<td class="cell">–</td>`;
    return `<td class="cell ${c.status}" title="${t().status[c.status]}">${esc(fmtValue(key, c.value, r))}${ICON[c.status]}<span class="sr">${t().status[c.status]}</span></td>`;
  };
  const targetOf = (key: string) => {
    for (const r of R) {
      const c = r.checks.find((x) => x.key === key);
      if (c) return `${esc(fmtRange(key, c.range, r.bpm))}${unvTag(c.source)}`;
    }
    return "";
  };
  const graded = [...keys, ...groupKeys].map((k) => `<tr><td class="k">${label(k)}</td><td class="tg">${targetOf(k)}</td>${R.map((r) => cell(r, k)).join("")}</tr>`).join("");
  const info = infoRows(R, new Set(keys));
  const infoHtml = info.length
    ? `<tr class="sep"><td colspan="${2 + R.length}">${E.extraRows}</td></tr>` + info.map(([name, f]) => `<tr class="info"><td class="k">${name}</td><td></td>${R.map((r) => `<td class="cell">${r.found ? esc(f(r)) : "–"}</td>`).join("")}</tr>`).join("")
    : "";
  const unreliable = R.filter((r) => r.unreliable).map((r) => E.table.tone(r.slot + 1));
  const attemptChecks = a.attemptChecks
    .map((c) => `<p class="data-note">${label(c.key)}${unvTag(c.source)}: ${statusHtml(c.status)} <span class="msg">${c.status === "pass" ? esc(fmtValue(c.key, c.value)) : esc(issueText(c))}</span></p>`)
    .join("");
  return `<section class="eval" aria-live="polite">
    <div class="eval-head"><span class="big">${E.attempt}</span>${a.pass ? statusHtml("pass", E.passed) : statusHtml("miss", E.failed)}
      <span class="meta">${misses ? E.misses(misses) : E.allHit} · ${bpm} BPM</span></div>
    <p class="issue">${esc(issueLine)}</p>
    ${unreliable.length ? `<p class="warn">${unreliable.join(", ")}: ${E.unreliable}</p>` : ""}
    <div class="grid-wrap"><table class="results"><thead>${head}</thead><tbody>${graded}${infoHtml}</tbody></table></div>
    ${attemptChecks}
    <p class="foot">${E.unvFoot} · ${E.nearFoot(Math.round(nearMargin * 100))} ${R.some((r) => r.relativeToStraight) ? `${E.relStraight}. ` : ""}${E.widthFoot}</p>
  </section>`;
}

/** One free-play note as a table row (the newest goes on top). */
export function freeRow(o: { time: string; midi: number; durSec: number; vib: Vibrato }): string {
  const F = t().free, v = vibOk(o.vib);
  const head = `<td class="num">${o.time}</td><td>${esc(noteName(o.midi))}</td><td class="num">${num(o.durSec, 1)} s</td>`;
  if (!v) return `<tr>${head}<td colspan="5" class="msg">${o.vib.status === "none" ? F.noVibrato : F.few(o.vib.cycles)}</td></tr>`;
  return `<tr>${head}<td class="num">${num(v.rateHz, 1)} Hz${v.pulsesPerBeat !== undefined ? ` · ${num(v.pulsesPerBeat, 1)}/♩` : ""}</td><td class="num">${num(v.widthCents)} c</td>
    <td class="num">${num(v.periodCV * 100)} / ${num(v.widthCV * 100)} %</td><td>${modeText(v.centerMode)}</td><td class="num">${signed(v.troughOffsetCents)} / ${signed(v.peakOffsetCents)} c</td></tr>`;
}
