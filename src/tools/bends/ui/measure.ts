// The Bend Coach's one page, laid out like the Vibrato Coach's free play: target, input row, the sounding note big,
// the curve with the target band, and a table of the bends of this session, newest on top.
import { bend, contour, freeReference, slice, vibrato } from "../../../shared/measure/analysis";
import { engine } from "../../../shared/measure/engine";
import { hzToMidi, midiToHz, noteName } from "../../../shared/measure/notes";
import { P } from "../../../shared/measure/params";
import { median, std } from "../../../shared/measure/stats";
import { windowSamplesFor, type Frame, type Note } from "../../../shared/measure/tracker";
import { inputRow, isSetUp, threshold } from "../../../shared/measure/ui/input-ui";
import { drawCurve, legend, pitchOf, startLive, VIEW_SEC, whenQuiet, type Live } from "../../../shared/measure/ui/live";
import { num, signed } from "../../../shared/fmt";
import { ICON } from "../../../shared/icons";
import type { ToolCtx } from "../../../shell/types";
import { type BendsState, TARGETS, type Target } from "../data";
import { t } from "./i18n";

export type BendRow = {
  startNote: string;
  targetCents: number;
  reached: boolean;
  /** Highest point in cents over the start note. */
  peakCents: number;
  /** The bend itself: from where the pitch leaves the fretted note to the target (±15 c), and its speed. */
  riseMs: number | null;
  speedCentsPerSec: number | null;
  /** Above the target (+15 c) after reaching it: how high and how long, until the pitch stays at the target. */
  overshootCents: number | null;
  overshootMs: number | null;
  overshootTooLong: boolean;
  /** The hold, from the end of the overshoot to the release. */
  holdStdCents: number | null;
  holdVibrato: boolean;
  released: boolean;
  /** Cents against the start note after the release. */
  landingCents: number | null;
  /** The nearest semitone to the held height (to the highest point when the target was not reached). */
  step: { semitones: number; offsetCents: number };
};

/** An overshoot longer than this is heard as a sharp note, not as the bend arriving. */
export const OVERSHOOT_MAX_MS = 100; // UNVERIFIED: an assumption, to be checked against real playing
const SETTLE_SEC = P.landingHoldSec.value; // the pitch counts as back at the target once it stays there this long

/**
 * One held note as a bend against targetCents over its start pitch (the first 100 ms); null without any pitch.
 * windowSec: the analysis window, which smears every movement over about its length; the hold leaves out half of it
 * at both ends, so the arrival and the release do not count as unsteady holding.
 */
export function measureBend(n: Note, a4: number, targetCents: number, windowSec = 0.04): BendRow | null {
  const ref = freeReference(n, a4);
  if (!ref) return null;
  const ct = contour(n, ref.hz);
  if (!ct.c.length) return null;
  const { t, c } = ct, len = c.length, tol = P.reachTolCents.value;
  const b = bend(ct, { attackTime: n.attackTime, bendCents: targetCents, tol: P.freePlayTolCents.value });
  const row: BendRow = {
    startNote: noteName(ref.midi), targetCents, reached: b.reached, peakCents: b.reached ? Math.max(...c) : targetCents - b.shortfallCents!,
    riseMs: null, speedCentsPerSec: null, overshootCents: null, overshootMs: null, overshootTooLong: false,
    holdStdCents: null, holdVibrato: false, released: b.releaseStartTime !== undefined, landingCents: b.landingCents ?? null,
    step: { semitones: 0, offsetCents: 0 },
  };
  let heldAt = row.peakCents;
  if (b.reached) {
    const reachI = t.indexOf(b.reachTime!);
    // the bend starts where the pitch last leaves the fretted note before reaching the target; the fretted note is
    // where it really sat in its first 100 ms (pressed sharp, it is not at 0 c)
    const fretted = median(c.filter((_, i) => t[i] < n.attackTime + P.freeRefSec.value));
    const startLevel = (Number.isFinite(fretted) ? Math.max(0, fretted) : 0) + tol;
    let startI = reachI;
    while (startI > 0 && c[startI - 1] > startLevel) startI--;
    startI = Math.max(0, startI - 1);
    const riseSec = t[reachI] - t[startI];
    row.riseMs = riseSec * 1000;
    row.speedCentsPerSec = riseSec > 0 ? (c[reachI] - c[startI]) / riseSec : null;
    // released to another note: no landing on the start note, so bend() finds no release; the pitch then drops for
    // good below the target (by more than releaseDropCents) and settles where it ended
    let releaseAt = b.releaseStartTime;
    if (releaseAt === undefined) {
      const drop = targetCents - P.releaseDropCents.value;
      let k = len - 1;
      while (k > reachI && c[k] < drop) k--;
      if (k < len - 1 && t[len - 1] - t[k + 1] >= SETTLE_SEC) {
        releaseAt = t[k + 1];
        row.released = true;
        row.landingCents = median(c.filter((_, i) => t[i] >= t[len - 1] - SETTLE_SEC));
      }
    }
    // the overshoot ends where the pitch stays at or under the target (+15 c) for SETTLE_SEC, before the release
    const end = releaseAt ?? t[len - 1] + 1;
    let settleI = -1;
    for (let i = reachI; i < len && t[i] < end && settleI < 0; i++) {
      if (c[i] > targetCents + tol) continue;
      let j = i;
      while (j + 1 < len && t[j + 1] < end && c[j + 1] <= targetCents + tol) j++;
      if (t[j] - t[i] >= SETTLE_SEC - 1e-9 || t[j + 1] === undefined || t[j + 1] >= end) settleI = i;
      else i = j;
    }
    const overEnd = settleI < 0 ? Math.min(end, t[len - 1]) : t[settleI]; // never settled: until the release or the last frame
    const over = c.filter((_, i) => i >= reachI && t[i] < overEnd);
    const above = t.filter((x, i) => i >= reachI && x < overEnd && c[i] > targetCents + tol);
    row.overshootCents = Math.max(0, Math.max(targetCents, ...over) - targetCents);
    row.overshootMs = above.length ? (overEnd - above[0]) * 1000 : 0;
    row.overshootTooLong = row.overshootMs > OVERSHOOT_MAX_MS;
    // the hold: from the end of the overshoot to the release, without the frames already falling into the release
    let e = len - 1;
    while (e > reachI && t[e] >= end) e--; // the last frame before the release starts
    while (e > reachI && c[e] < targetCents - tol) e--; // …that is still at the target, not already falling
    const from = overEnd + windowSec / 2, to = t[e] - windowSec / 2;
    const hold = slice(ct, from, to);
    if (hold.c.length) {
      const v = vibrato(slice(ct, from, to, targetCents), { tol: P.freePlayTolCents.value, attackTime: from });
      row.holdVibrato = v.status === "ok";
      if (!row.holdVibrato) row.holdStdCents = std(hold.c);
      heldAt = median(hold.c);
    } else heldAt = over.length ? median(over) : c[reachI]; // a touch of the target: no hold, no overshoot
  }
  const semitones = Math.max(0, Math.round(heldAt / 100));
  row.step = { semitones, offsetCents: Math.round(heldAt - semitones * 100) };
  return row;
}

export const stepText = (s: BendRow["step"]) => `${t().tones(s.semitones)}, ${signed(s.offsetCents)} c`;
export const notReachedText = (peakCents: number) => t().notReached(signed(peakCents));
export const riseText = (r: BendRow) =>
  r.reached ? `${num(r.riseMs!, 0)} ms${r.speedCentsPerSec ? ` · ${num(r.speedCentsPerSec, 0)} c/s` : ""}` : notReachedText(r.peakCents);
/** "+20 c · 40 ms", "· zu lang" when it lasted too long; "–" without an overshoot. */
export const overshootText = (r: BendRow) =>
  !r.overshootMs ? "–" : `${signed(r.overshootCents!)} c · ${num(r.overshootMs, 0)} ms${r.overshootTooLong ? ` · ${t().tooLong}` : ""}`;

function rowEl(r: BendRow): HTMLTableRowElement {
  const T = t();
  const hold = r.holdVibrato ? T.vibrato : r.holdStdCents !== null ? `±${num(r.holdStdCents, 1)} c` : "–";
  const cells = [
    r.startNote,
    T.tones(r.targetCents / 100),
    stepText(r.step),
    riseText(r),
    overshootText(r),
    hold,
    r.reached ? (r.released ? T.yes : T.no) : "–",
    r.landingCents === null ? "–" : `${signed(r.landingCents)} c`,
  ];
  const tr = document.createElement("tr");
  tr.dataset.bend = "";
  for (const [i, c] of cells.entries()) {
    const td = tr.insertCell();
    td.textContent = c;
    if (i === 2) td.dataset.step = "";
    if (i === 4 && r.overshootTooLong) td.dataset.long = "";
  }
  return tr;
}

type App = Pick<ToolCtx<BendsState>, "state" | "shared" | "save"> & Partial<Omit<ToolCtx<BendsState>, "state" | "shared" | "save">>;
const MAX_ROWS = 30; // presentation only

export const measurePage = (root: HTMLElement, app: App): (() => void) => {
  const T = t(), cal = app.shared.settings.calibration;
  root.innerHTML = `<a class="back" href="#/">${ICON.arrowLeft} ${T.shellName}</a><h1>${T.toolName}</h1>
    <div class="head">
      <div class="head-row">
        <label class="pick">${T.target} <select data-target>${TARGETS.map((c) => `<option value="${c}"${c === app.state.targetCents ? " selected" : ""}>${T.tones(c / 100)}</option>`).join("")}</select></label>
      </div>
      <div class="meter-row" data-input></div>
    </div>
    <div class="stage" aria-live="off"><div><span class="note-big" data-note>–</span> <span class="note-cents" data-cents></span></div><p class="msg" style="max-width:640px">${T.hint}</p></div>
    <canvas class="curve" data-curve role="img" aria-label="${T.toolName}"></canvas>
    ${legend([["line", T.legend.start], ["zone", T.legend.target]])}
    <div class="grid-wrap" style="margin-top:24px"><table class="freelog"><thead><tr>${T.cols.map((c) => `<th>${c}</th>`).join("")}</tr></thead>
      <tbody data-rows><tr><td colspan="8" class="msg">${T.empty}</td></tr></tbody></table></div>
    <p class="sr" aria-live="polite" data-announce></p>`;
  const $ = <E extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  let live: Live | null = null, raf = 0, rows = 0, left = false;
  let held = false, wait: (() => void) | undefined; // the tuner is open; what waits for the string to fall silent after it
  const refCache = new Map<number, number>();

  const pick = $<HTMLSelectElement>("[data-target]");
  pick.addEventListener("change", () => {
    app.state.targetCents = (TARGETS.find((c) => c === Number(pick.value)) ?? 200) as Target;
    app.save();
  });

  /** Display reference while a note sounds: the nearest semitone of its first 100 ms. */
  const refFor = (cur: { attackTime: number; frames: Frame[] }) => {
    if (refCache.has(cur.attackTime)) return refCache.get(cur.attackTime)!;
    const enough = cur.frames.length && cur.frames[cur.frames.length - 1].t >= cur.attackTime + P.freeRefSec.value;
    const r = freeReference({ ...cur, endTime: Infinity, held: false, maskedShare: 0 }, cal.a4);
    const hz = r?.hz ?? midiToHz(Math.round(hzToMidi(cur.frames[0]?.hzF ?? 440, cal.a4)), cal.a4);
    if (enough && r) refCache.set(cur.attackTime, hz);
    return hz;
  };

  const restart = () => {
    live?.stop();
    live = null;
    if (held || !isSetUp(app) || !engine.state.open) return;
    live = startLive({
      windowSamples: windowSamplesFor(engine.state.sampleRate, P.minHz.value),
      floorRms: cal.floorRms!,
      refAt: (_, cur) => (cur ? { hz: refFor(cur) } : null),
      onNote: (n) => {
        if (left || held || !n.held) return; // leaving and the tuner flush the sounding note: no practice ping, no write into the old page
        app.ping?.();
        const r = measureBend(n, cal.a4, app.state.targetCents, windowSamplesFor(engine.state.sampleRate, P.minHz.value) / engine.state.sampleRate);
        if (!r) return;
        const body = $("[data-rows]");
        if (!rows) body.innerHTML = "";
        body.prepend(rowEl(r));
        $("[data-announce]").textContent = `${r.startNote}: ${stepText(r.step)} · ${riseText(r)}`;
        rows++;
        while (body.children.length > MAX_ROWS) body.lastElementChild!.remove();
      },
    });
  };
  const row = inputRow($("[data-input]"), app, restart);
  restart();
  app.onHold?.((on) => {
    held = on;
    wait?.();
    if (!on) return void (wait = whenQuiet(threshold(cal.floorRms ?? 1), restart));
    restart(); // held: it only stops
    app.pauseTracking?.();
  });

  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!live) return;
    row.pitch(live.lastFrame);
    const p = pitchOf(live.lastFrame, cal.a4, threshold(cal.floorRms ?? 1));
    $("[data-note]").textContent = p ? p.name : "–";
    $("[data-cents]").textContent = p ? `${signed(p.cents)} c` : "";
    const tg = app.state.targetCents, tol = P.reachTolCents.value;
    drawCurve($<HTMLCanvasElement>("[data-curve]"), { t0: engine.now - VIEW_SEC, t1: engine.now, points: live.points, yMin: -100, yMax: tg + 100, zones: [{ lo: tg - tol, hi: tg + tol, label: T.tones(tg / 100) }] });
  };
  raf = requestAnimationFrame(loop);
  return () => {
    left = true;
    wait?.();
    cancelAnimationFrame(raf);
    live?.stop();
    row.destroy();
    engine.close(); // the shared input keeps the device for the next page during its grace period
  };
};
