// Allgemein › Gitarre › Messung und Kalibrierung: connection, noise floor, delay (8 clicks), click bleed (microphone
// only) and concert pitch. The measuring tools read these from the shared settings. From the Vibrato Coach.
import { dbfs, esc, num, signed } from "../shared/fmt";
import { type Click, type ClickPlayer, fromList, playClicks } from "../shared/measure/clicks";
import { engine } from "../shared/measure/engine";
import { P } from "../shared/measure/params";
import { measureBleed, measureLatency } from "../shared/measure/timing";
import { type Frame, measureFloor } from "../shared/measure/tracker";
import { matchesSaved, openSaved, recordFrames, threshold } from "../shared/measure/ui/input-ui";
import { t } from "./i18n";
import type { ShellCtx } from "./types";

/** Delay measurement: one bar to count in, then 8 clicks to pluck on, at the BPM most exercises use. */
const CAL = {
  bpm: { value: 60, source: "derived: the default BPM of most exercises" },
  countIn: { value: 4, source: "spec: one-bar count-in" },
  clicks: { value: 8, source: "spec" },
  bleedClicks: { value: 4, source: "spec" },
};
const dec = (x: number, d = 0) => num(x, d).replace("-", "−");

export function renderCalibration(el: HTMLElement, ctx: ShellCtx): () => void {
  const C = t().calibration;
  const cal = () => ctx.whole.shared.settings.calibration;
  el.innerHTML = `<section class="data-block" data-calib><h2>${C.title}</h2>
    <dl class="facts">
      <dt>${C.connection}</dt><dd><select data-type><option value="di">${C.di}</option><option value="mic">${C.mic}</option></select></dd>
      <dt>${C.floor}</dt><dd><span data-floor-val></span><button type="button" class="inline-btn" data-floor>${C.measure}</button><span class="msg" data-floor-msg aria-live="polite"></span><p class="data-note">${C.floorHelp}</p></dd>
      <dt>${C.latency}</dt><dd><span data-lat-val></span><button type="button" class="inline-btn" data-lat>${C.measure}</button><span class="msg" data-lat-msg aria-live="polite"></span><p class="data-note">${C.latencyHelp}</p><div data-lat-res></div></dd>
      <dt data-bleed-row>${C.bleed}</dt><dd data-bleed-row><span data-bleed-val></span><button type="button" class="inline-btn" data-bleed>${C.measure}</button><span class="msg" data-bleed-msg aria-live="polite"></span><p class="data-note">${C.bleedHelp}</p></dd>
      <dt>${C.a4}</dt><dd><input type="number" data-a4 min="430" max="450" step="0.5" value="${cal().a4}"> Hz</dd>
    </dl></section>`;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  let player: ClickPlayer | null = null, stopRec: (() => void) | null = null, disposed = false;

  const type = $<HTMLSelectElement>("[data-type]");
  type.value = cal().inputType;
  const showType = () => el.querySelectorAll<HTMLElement>("[data-bleed-row]").forEach((r) => (r.hidden = cal().inputType !== "mic"));
  showType();
  type.addEventListener("change", () => {
    cal().inputType = type.value === "mic" ? "mic" : "di";
    ctx.save();
    showType();
  });

  const showFloor = () => {
    const f = cal().floorRms;
    $("[data-floor-val]").textContent = f !== null ? C.floorValue(dec(dbfs(f), 1), dec(dbfs(threshold(f)), 1)) : C.notMeasured;
  };
  const showLat = () => {
    const l = cal().latencySec;
    $("[data-lat-val]").textContent = l === null ? C.notMeasured : C.latencyValue(dec(l * 1000));
  };
  const showBleed = () => {
    const c = cal();
    $("[data-bleed-val]").textContent = !c.bleedMeasured ? C.notMeasured : c.bleed ? C.bleedValue(dec(c.bleed.startSec * 1000), dec(c.bleed.endSec * 1000)) : C.bleedNone;
  };
  showFloor();
  showLat();
  showBleed();

  /** Opens the measuring input on the saved device (the shared input: no second device opening). */
  const ready = async (msg: HTMLElement): Promise<boolean> => {
    const mctx = { shared: ctx.whole.shared, save: ctx.save };
    if (matchesSaved(mctx)) return true; // else reopen: the device or channel changed above meanwhile
    const err = await openSaved(mctx, engine, { gone: () => disposed }); // measures only on the saved device
    if (err && !disposed) msg.textContent = err;
    return !err && !disposed;
  };

  $("[data-floor]").addEventListener("click", async () => {
    const msg = $("[data-floor-msg]");
    msg.textContent = C.measuring;
    if (!(await ready(msg))) return;
    stopRec?.();
    stopRec = recordFrames(P.noiseFloorSec.value, (frames) => {
      cal().floorRms = measureFloor(frames);
      ctx.save();
      showFloor();
      msg.textContent = C.saved;
    });
  });

  const runClicks = (n: number, countIn: number, onDone: (clickTimes: number[], frames: Frame[]) => void) => {
    const ac = engine.ctx!, spb = 60 / CAL.bpm.value, t0 = ac.currentTime + 0.3;
    const clicks: Click[] = Array.from({ length: countIn + n }, (_, i) => ({ t: t0 + i * spb, accent: i % 4 === 0, countIn: i < countIn, sub: false, bpm: CAL.bpm.value }));
    player?.stop();
    player = playClicks(ac, fromList(clicks));
    stopRec?.();
    stopRec = recordFrames(t0 + (countIn + n) * spb + 0.3 - ac.currentTime, (frames) => onDone(clicks.slice(countIn).map((c) => c.t), frames));
  };

  $("[data-lat]").addEventListener("click", async () => {
    const msg = $("[data-lat-msg]");
    if (cal().floorRms === null) return void (msg.textContent = C.needFloor);
    if (!(await ready(msg))) return;
    msg.textContent = C.countIn;
    $("[data-lat-res]").innerHTML = "";
    runClicks(CAL.clicks.value, CAL.countIn.value, (times, frames) => {
      const Lm = measureLatency(frames, times, threshold(cal().floorRms!));
      msg.textContent = Lm.found ? C.found(Lm.found, times.length) : C.noneFound;
      if (Lm.latencySec === null) return;
      const lat = Lm.latencySec, half = 30 / CAL.bpm.value, pos = (x: number) => `${50 + (x / half) * 50}%`;
      $("[data-lat-res]").innerHTML = `<div class="strip" role="img" aria-label="${esc(Lm.offsets.map((o) => (o === null ? "–" : `${signed(o * 1000)} ms`)).join(", "))}">
          <span class="zero"></span><span class="med" style="left:${pos(lat)}"></span>
          ${Lm.offsets.filter((o): o is number => o !== null).map((o) => `<span class="hit" style="left:${pos(o)}"></span>`).join("")}</div>
        <div class="strip-scale"><span>−${dec(half * 1000)} ms</span><span>${C.click}</span><span>+${dec(half * 1000)} ms</span></div>
        <div class="data-actions"><span>${C.median} <strong class="mono">${signed(lat * 1000)} ms</strong></span><button type="button" class="primary" data-keep>${C.keep}</button><button type="button" data-again>${C.again}</button></div>`;
      $("[data-keep]").addEventListener("click", () => {
        cal().latencySec = lat;
        ctx.save();
        showLat();
        $("[data-lat-res]").innerHTML = "";
        msg.textContent = C.saved;
      });
      $("[data-again]").addEventListener("click", () => $("[data-lat]").click());
    });
  });

  $("[data-bleed]").addEventListener("click", async () => {
    const msg = $("[data-bleed-msg]");
    if (cal().floorRms === null) return void (msg.textContent = C.needFloor);
    if (!(await ready(msg))) return;
    msg.textContent = C.muteAndWait;
    runClicks(CAL.bleedClicks.value, 0, (times, frames) => {
      const c = cal();
      c.bleed = measureBleed(frames, times, threshold(c.floorRms!));
      c.bleedMeasured = true;
      ctx.save();
      showBleed();
      msg.textContent = C.saved;
    });
  });

  const a4 = $<HTMLInputElement>("[data-a4]");
  a4.addEventListener("change", () => {
    const v = Number(a4.value);
    if (Number.isFinite(v) && v >= 430 && v <= 450) {
      cal().a4 = v;
      ctx.save();
    }
  });

  return () => {
    disposed = true;
    player?.stop();
    stopRec?.();
    engine.close();
  };
}
