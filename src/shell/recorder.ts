// The recorder's slot in the tool bar: record the guitar, stop, listen back. One take, in memory only. Recording leaves
// the page alone; playing holds it, since a microphone would hear the speaker. Built once in boot, so a take outlives
// a new bar (language).
import type { GuitarDeps } from "../shared/audio/deps";
import { openShared } from "../shared/audio/hub";
import { type AudioInput, listInputs } from "../shared/audio/input";
import { openSaved } from "../shared/audio/open-saved";
import { Take } from "../shared/audio/take";
import { esc } from "../shared/fmt";
import { ICON, icon } from "../shared/icons";
import type { BarTool } from "./bar";
import { t } from "./i18n";
import { clockText } from "./tracker";
import { inputFailure } from "./tuner";
import type { Shared } from "./types";

const REC = icon(`<circle cx="8" cy="8" r="4.5"/>`);
const STOP = icon(`<rect x="4" y="4" width="8" height="8" rx="1"/>`);
const PLAY = icon(`<path d="M5 3.5v9l7-4.5z"/>`);
const PAUSE = icon(`<path d="M5.5 3.5v9M10.5 3.5v9"/>`);
const BARS = 96;
const BAR_PEAKS = 5; // while recording one bar is 50 ms: the half left of the line holds the last 2.4 s
const SPEEDS = [1, 0.75, 0.5];

export type RecorderDeps = GuitarDeps & { audio: () => HTMLAudioElement; url: { create(b: Blob): string; revoke(u: string): void } };
type State = "empty" | "wait" | "rec" | "done" | "error";

export function createRecorder(o: {
  shared: () => Shared;
  /** Playing: the page must keep quiet. */
  hold: (on: boolean) => void;
  /** Something the bar shows has changed. */
  changed?: () => void;
  deps?: Partial<RecorderDeps>;
}): BarTool & { leave(): void } {
  const d: RecorderDeps = {
    openInput: openShared, listInputs, raf: (cb) => requestAnimationFrame(cb), caf: (id) => cancelAnimationFrame(id),
    audio: () => new Audio(), url: { create: (b) => URL.createObjectURL(b), revoke: (u) => URL.revokeObjectURL(u) }, ...o.deps,
  };
  let state: State = "empty", take: Take | null = null, length = 0, url = "";
  let note: string | null = null; // a failure, or the input lost: until the next take
  let mic: AudioInput | null = null, off: (() => void) | null = null, run = 0; // run: a newer start or a stop voids an open in progress
  let player: HTMLAudioElement | null = null, held = false, volume = 0.8, speed = 1;
  let redraw: (() => void) | null = null; // the open panel

  const playing = () => state === "done" && !!player && !player.paused;
  const changed = () => {
    redraw?.();
    o.changed?.();
  };
  // Space belongs to the exercise: it stops playing first (capture), then reaches the page
  const onKey = (e: KeyboardEvent) => {
    if (e.key === " " && !(e.target as HTMLElement)?.closest?.("input, select, textarea, .tool-bar")) pause();
  };
  function setHeld(on: boolean) {
    if (held === on) return;
    held = on;
    if (on) document.addEventListener("keydown", onKey, true);
    else document.removeEventListener("keydown", onKey, true);
    o.hold(on);
  }

  function audio() {
    if (player) return player;
    const a = (player = d.audio());
    a.preservesPitch = true;
    a.volume = volume;
    a.playbackRate = speed;
    for (const ev of ["pause", "ended"]) a.addEventListener(ev, () => (setHeld(false), changed()));
    a.addEventListener("play", () => (setHeld(true), changed())); // media keys can start it too
    return a;
  }
  function play() {
    if (state !== "done") return;
    const a = audio();
    if (a.ended || a.currentTime >= length - 0.05) a.currentTime = 0;
    setHeld(true);
    a.play().catch(() => (setHeld(false), changed()));
    changed();
  }
  function pause() {
    player?.pause();
    setHeld(false);
    changed();
  }
  function discard() {
    pause();
    if (url) d.url.revoke(url);
    url = "";
    player?.removeAttribute("src");
    take = null;
    length = 0;
    note = null;
    state = "empty";
    changed();
  }

  async function record() {
    if (state === "wait" || state === "rec") return;
    discard(); // a new take replaces the old one
    const mine = ++run;
    state = "wait";
    changed();
    const cfg = o.shared().settings.input;
    try {
      const r = await openSaved(d, cfg, () => mine !== run);
      if (!r.input) return;
      const inp = (mic = r.input);
      if (r.fallbackLabel) note = t().guitar.fallback(r.fallbackLabel);
      inp.setChannel(cfg.channel <= inp.channels ? cfg.channel - 1 : 0);
      const tk = (take = new Take(inp.sampleRate));
      off = inp.onChunk((c) => void (!tk.add(c.samples) && finish()));
      inp.onEnded(() => mic === inp && finish(t().tracker.recLost));
      state = "rec";
      changed();
    } catch (e) {
      if (mine !== run) return;
      state = "error";
      note = inputFailure(e);
      changed();
    }
  }
  /** Stop recording; lost: why it ended without being asked. */
  function finish(lost: string | null = null) {
    run++;
    if (state === "wait") {
      state = "empty";
      return changed();
    }
    if (state !== "rec") return;
    off?.();
    off = null;
    mic?.close();
    mic = null;
    note = lost;
    if (take && take.seconds > 0) {
      length = take.seconds;
      url = d.url.create(take.wav());
      const a = audio();
      a.src = url;
      a.currentTime = 0;
      state = "done";
    } else {
      take = null;
      state = "empty";
    }
    changed();
  }

  const position = () => (player ? Math.min(player.currentTime, length) : 0);
  return {
    id: "rec",
    get name() {
      return t().tracker.recorder;
    },
    icon: REC,
    value: () => (state === "rec" ? clockText(take!.seconds * 1000) : state === "done" ? clockText((playing() ? position() : length) * 1000) : null),
    running: () => state === "rec" || playing(),
    mark: () => (state === "rec" ? "live" : null),
    toggle: {
      get label() {
        return t().tracker.listen;
      },
      run: () => (state === "rec" ? finish() : playing() ? pause() : play()),
      look: () => {
        const tr = t().tracker;
        return state === "rec" ? { label: tr.stop, icon: STOP } : playing() ? { label: tr.pause, icon: PAUSE } : { label: tr.listen, icon: PLAY };
      },
    },
    leave: () => playing() && pause(),

    panel(el) {
      const tr = t().tracker;
      el.innerHTML = `<div class="rec" data-state="empty">
        <span class="rec-time" data-time></span>
        <div class="rec-wave" data-wave aria-hidden="true">${"<i></i>".repeat(BARS)}<span class="rec-line" data-line hidden></span></div>
        <span class="rec-note" data-note></span>
        <span class="rec-more" data-more hidden><a href="#/gitarre">${t().measure.setup}</a></span>
        <div class="tb-actions" data-actions></div>
        <label class="rec-row" data-extra><span>${tr.volume}</span><input type="range" min="0" max="100" step="1" value="${Math.round(volume * 100)}" data-volume><output data-volume-value>${Math.round(volume * 100)} %</output></label>
        <div class="rec-row" data-extra><span>${tr.tempo}</span><span class="rec-speed" role="group" aria-label="${tr.tempo}">${SPEEDS.map((s) => `<button type="button" data-speed="${s}">${s * 100} %</button>`).join("")}</span></div></div>`;
      const $ = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
      const root = $(".rec"), time = $("[data-time]"), wave = $("[data-wave]"), line = $("[data-line]"), noteEl = $("[data-note]"), more = $("[data-more]"), actions = $("[data-actions]");
      const bars = [...wave.querySelectorAll<HTMLElement>("i")], extras = [...el.querySelectorAll<HTMLElement>("[data-extra]")];
      const speeds = [...el.querySelectorAll<HTMLElement>("[data-speed]")];
      let shown = "";
      const text = (e: HTMLElement, s: string) => void (e.textContent !== s && (e.textContent = s));

      function draw() {
        const st = playing() ? "play" : state;
        root.dataset.state = st;
        const t1 = state === "done" ? `${clockText(position() * 1000)}<small> / ${clockText(length * 1000)}</small>` : clockText((state === "rec" ? take!.seconds : 0) * 1000);
        if (time.innerHTML !== t1) time.innerHTML = t1;
        // recording: the band runs in from the right and through the line; afterwards the whole take, the line where it plays
        const values: (number | null)[] = state === "rec" ? take!.live(BARS, BAR_PEAKS) : state === "done" ? take!.overview(BARS) : [];
        const top = state === "rec" || state === "done" ? Math.max(0.05, ...take!.overview(BARS)) : 1;
        const at = state === "done" && length ? position() / length : 0;
        bars.forEach((b, i) => {
          const v = values[i] ?? null;
          b.classList.toggle("ahead", v === null);
          b.classList.toggle("on", state === "done" && i / BARS < at);
          b.style.height = `${v === null ? 4 : Math.max(4, Math.sqrt(v / top) * 100)}%`;
        });
        line.hidden = state !== "rec" && state !== "done";
        line.style.left = state === "rec" ? "50%" : `${at * 100}%`;
        text(noteEl, note ?? { empty: tr.recMax, wait: tr.recWait, rec: tr.recGoesOn, done: playing() ? tr.recWaits : tr.recReplaces, error: "" }[state]);
        more.hidden = state !== "error";
        if (st !== shown) {
          shown = st;
          const rec = (cls: string, label: string) => `<button type="button" class="${cls}" data-do="rec">${REC}${label}</button>`;
          actions.innerHTML =
            st === "empty" || st === "error" ? rec("primary rec-dot", tr.record)
            : st === "wait" || st === "rec" ? `<button type="button" class="primary" data-do="stop">${STOP}${tr.stop}</button>`
            : `${st === "play" ? `<button type="button" class="primary" data-do="pause">${PAUSE}${tr.pause}</button>` : `<button type="button" class="primary" data-do="play">${PLAY}${tr.listen}</button>`}`
              + `<button type="button" class="rec-dot" data-do="rec" title="${esc(tr.againTitle)}">${REC}${tr.again}</button>`
              + `<button type="button" class="rec-bin" data-do="discard" title="${tr.discard}" aria-label="${tr.discard}">${ICON.bin}</button>`;
        }
        for (const x of extras) x.style.visibility = state === "done" ? "" : "hidden"; // keeps its room: the panel does not change height
        for (const b of speeds) b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === speed));
      }

      root.addEventListener("click", (e) => {
        const b = (e.target as HTMLElement).closest<HTMLElement>("[data-do], [data-speed], [data-wave]");
        if (!b) return;
        const act = b.dataset.do;
        if (act === "rec") void record();
        else if (act === "stop") finish();
        else if (act === "play") play();
        else if (act === "pause") pause();
        else if (act === "discard") discard();
        else if (b.dataset.speed) {
          speed = Number(b.dataset.speed);
          if (player) player.playbackRate = speed;
          draw();
        } else if (b === wave && state === "done") {
          const r = wave.getBoundingClientRect();
          audio().currentTime = Math.max(0, Math.min(1, ((e as MouseEvent).clientX - r.left) / r.width)) * length;
          play();
        }
      });
      $("[data-volume]").addEventListener("input", (e) => {
        volume = Number((e.target as HTMLInputElement).value) / 100;
        if (player) player.volume = volume;
        $("[data-volume-value]").textContent = `${Math.round(volume * 100)} %`;
      });

      let frameId: number | null = null;
      const frame = () => {
        draw();
        frameId = d.raf(frame);
      };
      redraw = draw;
      frame();
      return {
        close() {
          if (frameId !== null) d.caf(frameId);
          frameId = null;
          redraw = null;
        },
      };
    },
  };
}
