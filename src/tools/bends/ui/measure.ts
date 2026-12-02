// The Bend Coach's one page, laid out like the Vibrato Coach's free play: target, input row, the sounding note big,
// the curve with the target band, and a table of the bends of this session, newest on top.
import { bend, contour, freeReference } from "../../../shared/measure/analysis";
import { engine } from "../../../shared/measure/engine";
import { hzToMidi, midiToHz, noteName } from "../../../shared/measure/notes";
import { P } from "../../../shared/measure/params";
import { median } from "../../../shared/measure/stats";
import { windowSamplesFor, type Frame, type Note } from "../../../shared/measure/tracker";
import { inputRow, isSetUp, threshold } from "../../../shared/measure/ui/input-ui";
import { drawCurve, legend, pitchOf, startLive, VIEW_SEC, type Live } from "../../../shared/measure/ui/live";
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
  reachMs: number | null;
  overshootCents: number | null;
  holdStdCents: number | null;
  holdVibrato: boolean;
  released: boolean;
  /** Cents against the start note after the release. */
  landingCents: number | null;
  /** The nearest semitone to the held height (to the highest point when the target was not reached). */
  step: { semitones: number; offsetCents: number };
};

/** One held note as a bend against targetCents over its start pitch (the first 100 ms); null without any pitch. */
export function measureBend(n: Note, a4: number, targetCents: number): BendRow | null {
  const ref = freeReference(n, a4);
  if (!ref) return null;
  const ct = contour(n, ref.hz);
  if (!ct.c.length) return null;
  const b = bend(ct, { attackTime: n.attackTime, bendCents: targetCents, tol: P.freePlayTolCents.value });
  const peak = b.reached ? Math.max(...ct.c) : targetCents - b.shortfallCents!;
  const hold = b.hold;
  const heldAt = hold ? median(ct.c.filter((_, i) => ct.t[i] >= hold.from && ct.t[i] <= hold.to)) : peak;
  const semitones = Math.max(0, Math.round(heldAt / 100));
  return {
    startNote: noteName(ref.midi),
    targetCents,
    reached: b.reached,
    peakCents: peak,
    reachMs: b.reachMs ?? null,
    overshootCents: b.overshootCents ?? null,
    holdStdCents: b.holdStdCents ?? null,
    holdVibrato: hold?.vibrato.status === "ok",
    released: b.releaseStartTime !== undefined,
    landingCents: b.landingCents ?? null,
    step: { semitones, offsetCents: Math.round(heldAt - semitones * 100) },
  };
}

export const stepText = (s: BendRow["step"]) => `${t().tones(s.semitones)}, ${signed(s.offsetCents)} c`;
export const notReachedText = (peakCents: number) => t().notReached(signed(peakCents));

function rowEl(r: BendRow): HTMLTableRowElement {
  const T = t();
  const hold = r.holdVibrato ? T.vibrato : r.holdStdCents !== null ? `±${num(r.holdStdCents, 1)} c` : "–";
  const cells = [
    r.startNote,
    T.tones(r.targetCents / 100),
    stepText(r.step),
    r.reached ? `${num(r.reachMs!, 0)} ms` : notReachedText(r.peakCents),
    r.overshootCents === null ? "–" : `${num(r.overshootCents, 0)} c`,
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
      <tbody data-rows><tr><td colspan="8" class="msg">${T.empty}</td></tr></tbody></table></div>`;
  const $ = <E extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  let live: Live | null = null, raf = 0, rows = 0;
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
    if (!isSetUp(app) || !engine.state.open) return;
    live = startLive({
      windowSamples: windowSamplesFor(engine.state.sampleRate, P.minHz.value),
      floorRms: cal.floorRms!,
      refAt: (_, cur) => (cur ? { hz: refFor(cur) } : null),
      onNote: (n) => {
        if (!n.held) return;
        app.ping?.();
        const r = measureBend(n, cal.a4, app.state.targetCents);
        if (!r) return;
        const body = $("[data-rows]");
        if (!rows) body.innerHTML = "";
        body.prepend(rowEl(r));
        rows++;
        while (body.children.length > MAX_ROWS) body.lastElementChild!.remove();
      },
    });
  };
  const row = inputRow($("[data-input]"), app, restart);
  restart();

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
    cancelAnimationFrame(raf);
    live?.stop();
    row.destroy();
    engine.close(); // the shared input keeps the device for the next page during its grace period
  };
};
