// Guitar input helpers for the measuring tools: reopening the saved device, recording frames for a measurement, and
// the quiet input row under each page's toolbar (signal, device, level, a small tuner). From the Vibrato Coach.
import type { Shared } from "../../../shell/types";
import { t } from "../../../shell/i18n";
import { dbfs, esc, signed } from "../../fmt";
import { Engine, engine, InputError } from "../engine";
import { P } from "../params";
import { createFrameAnalyzer, windowSamplesFor, type Frame } from "../tracker";
import { pitchOf } from "./live";

/** What the measuring UI needs from its tool: the shared settings (input, calibration) and a way to store them. */
export type MeasureCtx = { shared: Shared; save(): boolean; ping?(): void };

type Calibration = { floorRms: number | null; a4: number };
// shortcut: local default until the shared calibration settings exist (Phase 3 Task 3 replaces this)
const calibration = (ctx: MeasureCtx): Calibration => (ctx.shared.settings as { calibration?: Calibration }).calibration ?? { floorRms: null, a4: 440 };

/** Opens the saved device (by id, else by name, else the default) on the saved channel. Returns an error text or null. */
export async function openSaved(ctx: MeasureCtx, eng: Engine = engine): Promise<string | null> {
  const s = ctx.shared.settings.input, channel0 = s.channel - 1;
  try {
    try {
      await eng.open(s.deviceId, channel0);
    } catch (e) {
      if (!(e instanceof InputError && e.kind === "notFound" && s.deviceId)) throw e;
      await eng.open(null, channel0);
      const match = (await Engine.listInputs()).find((d) => d.label && d.label === s.deviceLabel);
      if (match && match.label !== eng.state.deviceLabel) await eng.open(match.deviceId, channel0);
    }
    return null;
  } catch (e) {
    const E = t().guitar.errors;
    if (!(e instanceof InputError)) return String(e);
    return e.kind === "other" ? E.other(e.message) : E[e.kind];
  }
}

export const isSetUp = (ctx: MeasureCtx) => calibration(ctx).floorRms !== null;

/** Records frames for `sec` seconds from the open input (free-play window). */
export function recordFrames(sec: number, onDone: (frames: Frame[]) => void, windowSamples?: number): () => void {
  const fa = createFrameAnalyzer({ sampleRate: engine.state.sampleRate, windowSamples: windowSamples ?? windowSamplesFor(engine.state.sampleRate) });
  const frames: Frame[] = [], end = engine.now + sec;
  let done = false;
  const off = engine.onChunk((c) => {
    fa.push(c.samples, c.frame, (f) => frames.push(f));
    if (!done && engine.now >= end) {
      done = true;
      off();
      onDone(frames);
    }
  });
  return () => {
    done = true;
    off();
  };
}

export const threshold = (floorRms: number) => Math.max(floorRms, P.floorMinRms.value) * 10 ** (P.marginDb.value / 20);

const SCALE_MIN = -60; // the level bar shows −60 … 0 dBFS, as the notes' gate meter
const pct = (db: number) => Math.max(0, Math.min(1, (db - SCALE_MIN) / -SCALE_MIN)) * 100;
const TUNED_CENTS = P.tuningTolCents.value;

/**
 * The input row: signal dot, device, level with the note threshold, and a small tuner. Without a set-up guitar it
 * links to the guitar page; with a set-up but closed input it offers to start it. onReady runs once the input is
 * open (the page then starts its analysis).
 */
export function inputRow(el: HTMLElement, ctx: MeasureCtx, onReady: () => void) {
  const T = t().measure;
  let raf = 0;
  const floor = () => calibration(ctx).floorRms;
  const render = () => {
    if (!isSetUp(ctx)) {
      el.innerHTML = `<span class="signal"></span><span>${T.notReady}</span><a href="#/gitarre">${T.setup} →</a>`;
      return;
    }
    if (!engine.state.open) {
      el.innerHTML = `<span class="signal"></span><span class="meter-dev">${esc(ctx.shared.settings.input.deviceLabel ?? t().guitar.defaultDevice)}</span><button type="button" class="inline-btn" data-open>${T.start}</button><span class="err" data-err></span>`;
      el.querySelector("[data-open]")!.addEventListener("click", async () => {
        const err = await openSaved(ctx);
        if (err) el.querySelector("[data-err]")!.textContent = err;
        else {
          render();
          onReady();
        }
      });
      return;
    }
    const thr = threshold(floor()!);
    el.innerHTML = `<span class="signal" data-sig></span><span class="meter-dev">${esc(engine.state.deviceLabel || t().guitar.defaultDevice)}${engine.state.channels > 1 ? ` · ${T.channel(engine.state.channel + 1)}` : ""}</span>
      <span class="meter-slot"><span class="gmeter"><span class="gmeter-track"><span class="gmeter-fill" data-fill></span><span class="gmeter-gate" style="left:${pct(dbfs(thr))}%"></span></span></span></span>
      <span class="mini-tuner" aria-live="off"><b data-note>–</b><span class="scale"><span class="mark" data-mark hidden></span></span><small data-cents></small></span>`;
  };
  render();
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const fill = el.querySelector<HTMLElement>("[data-fill]");
    if (!fill || !engine.state.open) return;
    const thr = threshold(floor()!), lvl = dbfs(engine.state.peaks[engine.state.channel] ?? 0);
    fill.style.width = `${pct(lvl)}%`;
    fill.style.setProperty("--g", lvl <= dbfs(thr) ? "100%" : `${(pct(dbfs(thr)) / pct(lvl)) * 100}%`);
    el.querySelector("[data-sig]")?.toggleAttribute("data-on", lvl > dbfs(thr));
  };
  raf = requestAnimationFrame(loop);
  return {
    /** Shows the pitch of the latest frame in the small tuner. */
    pitch(f: Frame | null) {
      const note = el.querySelector("[data-note]"), mark = el.querySelector<HTMLElement>("[data-mark]"), cents = el.querySelector("[data-cents]");
      if (!note || !mark || !cents) return;
      const p = pitchOf(f, calibration(ctx).a4, threshold(floor() ?? 1));
      note.textContent = p ? p.name : "–";
      mark.hidden = !p;
      cents.textContent = p ? `${signed(p.cents)} c` : "";
      if (p) {
        mark.style.left = `${50 + Math.max(-50, Math.min(50, p.cents))}%`;
        mark.toggleAttribute("data-tuned", Math.abs(p.cents) <= TUNED_CENTS);
      }
    },
    render,
    destroy: () => cancelAnimationFrame(raf),
  };
}
