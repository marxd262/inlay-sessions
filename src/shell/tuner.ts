// The tuner's slot in the tool bar: a small stroke over a line, and a strobe under it. It listens only while its panel
// is open, and asks the page to hold meanwhile: what is played to tune must not count as an answer.
import { openSaved } from "../shared/audio/open-saved";
import type { GuitarDeps } from "../shared/audio/deps";
import { openShared } from "../shared/audio/hub";
import { type AudioInput, InputError, listInputs } from "../shared/audio/input";
import { type Reading, strobeStep, TUNED_CENTS, Tuning } from "../shared/audio/tuning";
import { esc, num } from "../shared/fmt";
import { icon } from "../shared/icons";
import { label } from "../shared/note-names";
import type { BarTool } from "./bar";
import { t } from "./i18n";
import type { Shared } from "./types";

const ICON = icon(`<path d="M5.5 2v4.5a2.5 2.5 0 0 0 5 0V2M8 9v5"/>`);
const GLIDE_MS = 60;
const STROBE_PERIOD = 32; // px: the widest stripes; the others fit into it

/** What a failed input says, in the guitar page's words; the tuner and the recorder show it with a link there. */
export function inputFailure(e: unknown): string {
  const tg = t().guitar, ie = e instanceof InputError ? e : new InputError("other", String(e));
  return ie.kind === "other" ? tg.errors.other(ie.message) : tg.errors[ie.kind];
}

export function createTuner(o: { shared: () => Shared; hold: (on: boolean) => void; deps?: Partial<GuitarDeps> }): BarTool {
  const d: GuitarDeps = { openInput: openShared, listInputs, raf: (cb) => requestAnimationFrame(cb), caf: (id) => cancelAnimationFrame(id), ...o.deps };
  const tr = t().tracker;
  return {
    id: "tuner", name: tr.tuner, icon: ICON,
    value: () => null,
    running: () => false,
    panel(el, close) {
      const { input: cfg, calibration } = o.shared().settings;
      el.innerHTML = `<div class="tn" data-state="wait">
        <span class="tn-a4" data-a4${calibration.a4 === 440 ? " hidden" : ""}>A = ${num(calibration.a4, calibration.a4 % 1 ? 1 : 0)} Hz</span>
        <span class="tn-note" data-note>–</span><span class="tn-cents" data-cents>${tr.tunerWait}</span>
        <div class="gt-scale" aria-hidden="true"><span class="gt-mid"></span><span class="gt-needle" data-needle data-idle></span></div>
        <div class="tn-strobe" data-strobe aria-hidden="true"><i></i><i></i><i></i></div>
        <span class="tn-more" data-more hidden></span></div>`;
      const $ = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
      const root = $(".tn"), note = $("[data-note]"), cents = $("[data-cents]"), needle = $("[data-needle]"), more = $("[data-more]");
      const stripes = [...el.querySelectorAll<HTMLElement>("[data-strobe] i")];
      let mic: AudioInput | null = null, gone = false, frameId: number | null = null;
      let before = 0, stroke = 0, phase = 0, shown: number | null = null; // shown: the note on display

      const text = (e: HTMLElement, s: string) => void (e.textContent !== s && (e.textContent = s));
      function draw(r: Reading | null, dt: number) {
        if (r && r.midi !== shown) {
          note.innerHTML = `${label(r.midi % 12, "sharp")}<sub>${Math.floor(r.midi / 12) - 1}</sub>`;
          stroke = r.cents; // a new note is where it is; only changes of the same one glide
        } else if (r) stroke += (r.cents - stroke) * (1 - Math.exp(-dt / GLIDE_MS));
        else if (shown !== null) note.textContent = "–";
        shown = r?.midi ?? null;
        const tuned = !!r && Math.abs(stroke) <= TUNED_CENTS;
        root.dataset.state = !r ? "idle" : tuned ? "tuned" : "on";
        text(cents, !r ? tr.tunerIdle : tuned ? tr.tuned : tr.cent(Math.round(stroke)));
        needle.toggleAttribute("data-idle", !r);
        needle.toggleAttribute("data-tuned", tuned);
        if (!r) return;
        needle.style.transform = `translateX(${Math.max(-50, Math.min(50, stroke))}%)`;
        phase = (phase + strobeStep(r.fine, dt)) % STROBE_PERIOD;
        for (const s of stripes) s.style.backgroundPositionX = `calc(50% + ${phase}px)`;
      }
      const letGo = () => {
        if (frameId !== null) d.caf(frameId);
        frameId = null;
        mic?.close();
        mic = null;
      };
      function fail(msg: string) {
        letGo();
        draw(null, 0);
        root.dataset.state = "error";
        text(cents, msg);
        more.innerHTML = `<a href="#/gitarre">${t().measure.setup}</a>`;
        more.hidden = false;
      }
      async function listen() {
        const tg = t().guitar;
        try {
          const r = await openSaved(d, cfg, () => gone);
          if (!r.input) return;
          const inp = (mic = r.input);
          const ch = cfg.channel <= inp.channels ? cfg.channel - 1 : 0;
          const tuning = new Tuning(inp.sampleRate, { gateDb: cfg.gateDb, a4: calibration.a4, detector: cfg.detector });
          const buf = new Float32Array(inp.bufferSize);
          inp.onEnded(() => mic === inp && fail(tg.ended));
          if (r.fallbackLabel) {
            more.innerHTML = esc(tg.fallback(r.fallbackLabel));
            more.hidden = false;
          }
          draw(null, 0);
          const frame = (now: number) => {
            inp.read(ch, buf);
            draw(tuning.frame(buf, now), before ? now - before : 0);
            before = now;
            frameId = d.raf(frame);
          };
          frameId = d.raf(frame);
        } catch (e) {
          if (!gone) fail(inputFailure(e));
        }
      }
      // Space belongs to the exercise: it closes the tuner first (capture), then reaches the page, which goes on
      const onKey = (e: KeyboardEvent) => {
        if (e.key === " " && !(e.target as HTMLElement)?.closest?.("input, select, textarea, .tool-bar")) close();
      };
      document.addEventListener("keydown", onKey, true);
      o.hold(true);
      void listen();
      return {
        close() {
          gone = true;
          document.removeEventListener("keydown", onKey, true);
          letGo();
          o.hold(false);
        },
      };
    },
  };
}
