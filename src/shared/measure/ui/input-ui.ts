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

const calibration = (ctx: MeasureCtx) => ctx.shared.settings.calibration;

/**
 * Opens the saved device on the saved channel. When it is missing, opts.fallback (an explicit click) looks for it by
 * name (browsers sometimes give a device a new id) and otherwise opens the default input, reports that through
 * opts.onFallback and saves nothing; without it (automatic start, calibration) a missing device is an error and no
 * other input is opened: never a silent switch.
 * opts.gone: the page was left meanwhile, so the input is given back. Returns an error text or null.
 */
export async function openSaved(
  ctx: MeasureCtx,
  eng: Engine = engine,
  opts: { fallback?: boolean; onFallback?: (missing: string) => void; gone?: () => boolean } = {},
): Promise<string | null> {
  const s = ctx.shared.settings.input, channel0 = s.channel - 1;
  const left = () => {
    if (!opts.gone?.()) return false;
    eng.close();
    return true;
  };
  const E = t().guitar.errors;
  try {
    let substitute = false;
    try {
      await eng.open(s.deviceId, channel0);
    } catch (e) {
      if (!(e instanceof InputError && e.kind === "notFound" && s.deviceId)) throw e;
      if (!opts.fallback) return E.notFound; // no automatic look around: that would open another input
      await eng.open(null, channel0); // grants access, so the inputs can be listed by name
      if (left()) return null;
      const match = (await Engine.listInputs().catch(() => [])).find((d) => d.label && d.label === s.deviceLabel);
      if (left()) return null;
      if (match && match.label !== eng.state.deviceLabel) await eng.open(match.deviceId, channel0);
      substitute = !match && eng.state.deviceLabel !== s.deviceLabel;
    }
    if (left() || !eng.state.open) return null;
    if (substitute) {
      opts.onFallback?.(s.deviceLabel ?? s.deviceId ?? "");
      return null; // the default input stands in for this session only; the saved device stays the choice
    }
    // keep what was really opened (a new id of the same device, a channel it lacks), as Notes does
    const st = eng.state, next = { deviceId: st.deviceId, deviceLabel: st.deviceLabel || s.deviceLabel, channel: st.channel + 1 };
    if (next.deviceId !== s.deviceId || next.deviceLabel !== s.deviceLabel || next.channel !== s.channel) {
      Object.assign(s, next);
      ctx.save();
    }
    return null;
  } catch (e) {
    if (!(e instanceof InputError)) return String(e);
    return e.kind === "other" ? E.other(e.message) : E[e.kind];
  }
}

export const isSetUp = (ctx: MeasureCtx) => calibration(ctx).floorRms !== null;

/** The open measuring input is the saved device on the saved channel (both may change on the guitar page). */
export function matchesSaved(ctx: MeasureCtx, eng: Engine = engine): boolean {
  const s = ctx.shared.settings.input, st = eng.state;
  return st.open && st.channel === Math.min(s.channel - 1, st.channels - 1) && (s.deviceId === null || st.deviceId === s.deviceId);
}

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
 * links to the guitar page. A set-up guitar starts on its own; a click is asked for only when the device was lost
 * (no silent switch to another input) or the browser holds audio back until the first gesture. onReady runs once the
 * input is open (the page then starts its analysis).
 */
export function inputRow(el: HTMLElement, ctx: MeasureCtx, onReady: () => void) {
  const T = t().measure;
  let raf = 0, gone = false, opening = false, fallback: string | null = null;
  /** fallback: only on a click; the automatic start never switches to another input */
  const start = async (allowFallback: boolean) => {
    if (opening) return;
    opening = true;
    fallback = null;
    const err = await openSaved(ctx, engine, { fallback: allowFallback, onFallback: (m) => (fallback = m), gone: () => gone });
    opening = false;
    if (gone) return;
    render();
    if (err) el.querySelector("[data-err]")!.textContent = err;
    else if (engine.state.open) onReady();
  };
  const floor = () => calibration(ctx).floorRms;
  const render = () => {
    if (!isSetUp(ctx)) {
      el.innerHTML = `<span class="signal"></span><span>${T.notReady}</span><a href="#/gitarre">${T.setup} →</a>`;
      return;
    }
    if (!engine.state.open) {
      el.innerHTML = `<span class="signal"></span><span class="meter-dev">${esc(ctx.shared.settings.input.deviceLabel ?? t().guitar.defaultDevice)}</span><button type="button" class="inline-btn" data-open>${T.start}</button><span class="err" data-err aria-live="polite">${engine.state.lost ? esc(t().guitar.ended) : ""}</span>`;
      el.querySelector("[data-open]")!.addEventListener("click", () => void start(true));
      return;
    }
    if (engine.ctx?.state === "suspended") {
      el.innerHTML = `<span class="signal"></span><span class="meter-dev">${esc(engine.state.deviceLabel || t().guitar.defaultDevice)}</span><button type="button" class="inline-btn" data-resume>${T.start}</button>`;
      el.querySelector("[data-resume]")!.addEventListener("click", () => void engine.resume());
      return;
    }
    const thr = threshold(floor()!);
    el.innerHTML = `<span class="signal" data-sig></span><span class="meter-dev">${esc(engine.state.deviceLabel || t().guitar.defaultDevice)}${engine.state.channels > 1 ? ` · ${T.channel(engine.state.channel + 1)}` : ""}</span>
      <span class="meter-slot"><span class="gmeter"><span class="gmeter-track"><span class="gmeter-fill" data-fill></span><span class="gmeter-gate" style="left:${pct(dbfs(thr))}%"></span></span></span></span>
      ${fallback ? `<span class="err" data-fallback>${esc(t().guitar.fallback(fallback))}</span>` : ""}
      <span class="tuner tuner-compact" aria-live="off"><b data-note>–</b><span class="tuner-scale"><span class="tuner-mark" data-mark hidden></span></span><span class="tuner-cents" data-cents></span></span>`;
  };
  render();
  const offChange = engine.onChange(() => !gone && !opening && render()); // device lost, audio resumed or suspended
  // the browser lets audio run only after a gesture: any click or key on the page starts it
  const wake = () => engine.ctx?.state === "suspended" && void engine.resume();
  document.addEventListener("pointerdown", wake);
  document.addEventListener("keydown", wake);
  if (isSetUp(ctx) && !engine.state.open && !engine.state.lost) void start(false);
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
    destroy: () => {
      gone = true;
      offChange();
      document.removeEventListener("pointerdown", wake);
      document.removeEventListener("keydown", wake);
      cancelAnimationFrame(raf);
    },
  };
}
