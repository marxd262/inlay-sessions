// Free play, laid out like the exercise page: toolbar, input row, the sounding note big in the middle, the curve,
// and a table of held notes with the newest on top.
import { endless, playClicks, type ClickPlayer } from "../../../shared/measure/clicks";
import { engine } from "../../../shared/measure/engine";
import { contour, freeReference, vibrato } from "../../../shared/measure/analysis";
import { hzToMidi, midiToHz, noteName, STRING_NAMES, stringFretMidi } from "../../../shared/measure/notes";
import { P } from "../../../shared/measure/params";
import { windowSamplesFor, type Frame } from "../../../shared/measure/tracker";
import type { Page } from "../app";
import { backLink } from "./exercises";
import { signed } from "./fmt";
import { t } from "./i18n";
import { inputRow, isSetUp, threshold } from "../../../shared/measure/ui/input-ui";
import { drawCurve, legend, pitchOf, startLive, VIEW_SEC, whenQuiet, type Live } from "../../../shared/measure/ui/live";
import { freeRow } from "./result";

const MAX_ROWS = 30; // presentation only

export const freePage: Page = (root, app) => {
  const s = app.shared.settings.calibration, F = t().free, E = t().exercise;
  const numCol = new Set([0, 2, 3, 4, 5, 7]);
  root.innerHTML = `${backLink("#/vibrato", t().back)}<h1>${F.title}</h1>
    <div class="head">
      <div class="head-row">
        <label class="pick">${F.ref} <select data-ref><option value="auto">${F.auto}</option><option value="pick">${F.pick}</option></select></label>
        <span data-pick hidden><label class="pick">${F.string} <select data-str>${[1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}"${n === 2 ? " selected" : ""}>${n} (${STRING_NAMES[n]})</option>`).join("")}</select></label>
          <label class="pick">${F.fret} <input type="number" data-fret min="0" max="24" value="10"></label> <strong class="mono" data-pick-name></strong></span>
        <span class="head-spacer"></span>
        <label class="pick">${F.tempo} <input type="number" data-tempo min="40" max="160" value="60"> BPM</label>
        <button type="button" data-metro aria-pressed="false">${F.metro}</button>
      </div>
      <div class="meter-row" data-input></div>
    </div>
    <div class="stage" aria-live="off"><div><span class="note-big" data-note>–</span> <span class="note-cents" data-cents></span></div><p class="msg" style="max-width:640px">${F.hint}</p></div>
    <canvas class="curve" data-curve role="img" aria-label="${F.title}"></canvas>
    ${legend([["line", E.legend.ref], ["zone", `±${P.freePlayTolCents.value} c`], ["mark", E.legend.mark]])}
    <div class="grid-wrap" style="margin-top:24px"><table class="freelog"><thead><tr>${F.cols.map((c, i) => `<th${numCol.has(i) ? ' class="num"' : ""}>${c}</th>`).join("")}</tr></thead>
      <tbody data-rows><tr><td colspan="8" class="msg">${F.empty}</td></tr></tbody></table></div>
    <p class="foot">${E.widthFoot}</p>`;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  let live: Live | null = null, player: ClickPlayer | null = null, raf = 0, metro = false, rows = 0, left = false;
  let held = false, wait: (() => void) | undefined; // the tuner is open; what waits for the string to fall silent after it
  const refCache = new Map<number, number>();

  const target = () => ($<HTMLSelectElement>("[data-ref]").value === "pick" ? midiToHz(stringFretMidi(Number($<HTMLSelectElement>("[data-str]").value), Number($<HTMLInputElement>("[data-fret]").value)), s.a4) : null);
  const bpm = () => {
    const v = Number($<HTMLInputElement>("[data-tempo]").value);
    return v >= 40 && v <= 160 ? v : 60;
  };
  /** Display reference while a note sounds: the chosen target, else the nearest semitone of its first 100 ms. */
  const refFor = (cur: { attackTime: number; frames: Frame[] }) => {
    const tg = target();
    if (tg) return tg;
    if (refCache.has(cur.attackTime)) return refCache.get(cur.attackTime)!;
    const enough = cur.frames.length && cur.frames[cur.frames.length - 1].t >= cur.attackTime + P.freeRefSec.value;
    const r = freeReference({ ...cur, endTime: Infinity, held: false, maskedShare: 0 }, s.a4);
    const hz = r?.hz ?? midiToHz(Math.round(hzToMidi(cur.frames[0]?.hzF ?? 440, s.a4)), s.a4);
    if (enough && r) refCache.set(cur.attackTime, hz);
    return hz;
  };

  const restart = () => {
    live?.stop();
    live = null;
    if (held || !isSetUp(app) || !engine.state.open) return;
    const tg = target();
    const ws = windowSamplesFor(engine.state.sampleRate, tg ? tg * 2 ** (-1 / 12) : P.minHz.value);
    live = startLive({
      windowSamples: ws,
      floorRms: s.floorRms!,
      refAt: (_, cur) => (cur ? { hz: refFor(cur) } : null),
      onNote: (n) => {
        if (left || held || !n.held) return; // leaving and the tuner flush the sounding note: no practice ping, no write into the old page
        app.ping?.();
        const tHz = target(), r = tHz ? { hz: tHz, midi: Math.round(hzToMidi(tHz, s.a4)) } : freeReference(n, s.a4);
        if (!r) return;
        const vib = vibrato(contour(n, r.hz), { tol: P.freePlayTolCents.value, bpm: metro ? bpm() : undefined, attackTime: n.attackTime, windowSec: ws / engine.state.sampleRate });
        const time = new Date().toLocaleTimeString(t().locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const body = $("[data-rows]");
        if (!rows) body.innerHTML = "";
        body.insertAdjacentHTML("afterbegin", freeRow({ time, midi: r.midi, durSec: n.endTime - n.attackTime, vib }));
        rows++;
        while (body.children.length > MAX_ROWS) body.lastElementChild!.remove();
      },
    });
  };
  const row = inputRow($("[data-input]"), app, restart);

  const showPick = () => {
    $("[data-pick]").hidden = $<HTMLSelectElement>("[data-ref]").value !== "pick";
    const tg = target();
    $("[data-pick-name]").textContent = tg ? noteName(hzToMidi(tg, s.a4)) : "";
  };
  for (const sel of ["[data-ref]", "[data-str]", "[data-fret]"]) $(sel).addEventListener("change", () => (showPick(), restart()));
  const startMetro = () => {
    player?.stop();
    if (engine.ctx) player = playClicks(engine.ctx, endless(engine.now + 0.2, bpm()), () => app.ping?.());
  };
  $("[data-tempo]").addEventListener("change", () => metro && startMetro());
  $("[data-metro]").addEventListener("click", () => {
    metro = !metro && !!engine.ctx;
    $("[data-metro]").setAttribute("aria-pressed", String(metro));
    $("[data-metro]").classList.toggle("primary", metro);
    if (metro) startMetro();
    else {
      player?.stop();
      app.pauseTracking?.();
    }
  });
  showPick();
  restart();
  app.onHold?.((on) => {
    held = on;
    wait?.();
    if (!on) {
      wait = whenQuiet(threshold(s.floorRms ?? 1), restart);
      if (metro) startMetro();
      return;
    }
    restart(); // held: it only stops
    player?.stop();
    app.pauseTracking?.();
  });

  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!live) return;
    row.pitch(live.lastFrame);
    const p = pitchOf(live.lastFrame, s.a4, threshold(s.floorRms ?? 1));
    $("[data-note]").textContent = p ? p.name : "–";
    $("[data-cents]").textContent = p ? `${signed(p.cents)} c` : "";
    drawCurve($<HTMLCanvasElement>("[data-curve]"), { t0: engine.now - VIEW_SEC, t1: engine.now, points: live.points, yMin: -100, yMax: 150, zones: [{ lo: -P.freePlayTolCents.value, hi: P.freePlayTolCents.value, label: `±${P.freePlayTolCents.value} c` }] });
  };
  raf = requestAnimationFrame(loop);
  return () => {
    left = true;
    wait?.();
    cancelAnimationFrame(raf);
    live?.stop();
    player?.stop();
    row.destroy();
    engine.close(); // the shared input keeps the device for the next page during its grace period
  };
};
