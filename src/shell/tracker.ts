// Practice time in the tool bar: the automatic time, the stopwatch and the timer, as three slots of bar.ts.
import { icon } from "../shared/icons";
import { type BarTool, createBar } from "./bar";
import { clockMs, dayStart, IDLE_MS, pauseAuto, pauseClock, ping, resetClock, setTimer, splitClocks, startClock, tickTimer, totalsByTool } from "./practice";
import { durationText } from "../shared/fmt";
import { t } from "./i18n";
import type { Shared } from "./types";

const SAVE_EVERY_MS = 30_000;
const PRESETS = [5, 10, 15, 20];
const DEFAULT_TIMER_MS = 10 * 60_000;

/** "mm:ss", or "h:mm:ss" from one hour on. */
export function clockText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const ICONS = {
  stopwatch: icon(`<circle cx="8" cy="9" r="5"/><path d="M8 9V6.5M6.5 2h3M12 4.5l1-1"/>`),
  timer: icon(`<path d="M3.5 2h9M3.5 14h9M4.5 2v1.5C4.5 6 8 6.5 8 8s-3.5 2-3.5 4.5V14M11.5 2v1.5C11.5 6 8 6.5 8 8s3.5 2 3.5 4.5V14"/>`),
  reset: icon(`<path d="M3 8a5 5 0 1 0 1.5-3.5M3 2.5V5h2.5"/>`),
};

/** The floating bar shared by all pages; more: further slots after the timer. */
export function mountTracker(app: { readonly shared: Shared; save(): boolean }, tool: () => string, more: BarTool[] = []) {
  const tr = t().tracker;
  const p = () => app.shared.practice;
  const cfg = () => app.shared.settings.tracker;
  let audio: AudioContext | undefined;

  function chime() {
    if (!audio) return;
    const now = audio.currentTime;
    [0, 0.25].forEach((d, i) => {
      const o = audio!.createOscillator();
      const g = audio!.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.4, now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.4);
      o.connect(g).connect(audio!.destination);
      o.start(now + d);
      o.stop(now + d + 0.4);
    });
  }

  const act = (fn: () => void) => () => {
    fn();
    app.save();
    render();
  };
  const today = (now: number) => durationText(Object.values(totalsByTool(p().log, dayStart(now), now + 1)).reduce((a, b) => a + b, 0));
  /** The phase being counted right now, ticking like the stopwatch; null: nothing is being counted. */
  const phase = (now: number) => {
    const last = p().autoOpen !== null ? p().log[p().autoOpen!] : undefined;
    return cfg().auto && last && now - last.end <= IDLE_MS ? clockText(now - last.start) : null;
  };
  const begun = (c: { acc: number; since: number | null }) => c.since !== null || c.acc > 0;
  const left = (now: number) => clockText((p().timer.duration || DEFAULT_TIMER_MS) - clockMs(p().timer, now));
  const toggleStopwatch = act(() => {
    const sw = p().stopwatch;
    if (sw.since === null) startClock(sw, Date.now());
    else pauseClock(p(), "stopwatch", Date.now(), tool());
  });
  const toggleTimer = act(() => {
    const tm = p().timer;
    if (tm.since !== null) return pauseClock(p(), "timer", Date.now(), tool());
    if (tm.duration - tm.acc <= 0) setTimer(p(), tm.duration || DEFAULT_TIMER_MS);
    if (typeof AudioContext !== "undefined") audio ??= new AudioContext(); // created on a click, so it may play later
    startClock(p().timer, Date.now());
  });
  const playLabel = (c: { acc: number; since: number | null }) => (c.since !== null ? tr.pause : begun(c) ? tr.goOn : tr.start);

  const auto: BarTool = {
    id: "auto", name: tr.title, icon: "",
    value: (now) => phase(now) ?? today(now),
    running: (now) => phase(now) !== null,
    panel(el) {
      el.innerHTML = `<p class="tb-line"><span>${tr.today}</span><strong data-today></strong></p>
        <p class="tb-line"><span>${tr.phase}</span><strong data-phase></strong></p>
        <label class="tb-line">${tr.autoOn} <input type="checkbox" data-auto></label>
        <a href="#/zeit">${tr.allTimes}</a>`;
      const box = el.querySelector<HTMLInputElement>("[data-auto]")!;
      box.addEventListener("change", act(() => (cfg().auto = box.checked)));
      return {
        update(now) {
          el.querySelector("[data-today]")!.textContent = today(now);
          el.querySelector("[data-phase]")!.textContent = phase(now) ?? "–";
          box.checked = cfg().auto;
        },
      };
    },
  };
  const stopwatch: BarTool = {
    id: "stopwatch", name: tr.stopwatch, icon: ICONS.stopwatch,
    value: (now) => (begun(p().stopwatch) ? clockText(clockMs(p().stopwatch, now)) : null),
    running: () => p().stopwatch.since !== null,
    toggle: { label: `${tr.stopwatch}: ${tr.startPause}`, run: toggleStopwatch },
    panel(el) {
      el.innerHTML = `<span class="tb-big" data-sw></span>
        <div class="tb-actions"><button type="button" class="primary" data-sw-toggle></button><button type="button" data-sw-reset aria-label="${tr.stopwatch}: ${tr.reset}" title="${tr.reset}">${ICONS.reset}</button></div>`;
      el.querySelector("[data-sw-toggle]")!.addEventListener("click", toggleStopwatch);
      el.querySelector("[data-sw-reset]")!.addEventListener("click", act(() => resetClock(p(), "stopwatch", Date.now(), tool())));
      return {
        update(now) {
          el.querySelector("[data-sw]")!.textContent = clockText(clockMs(p().stopwatch, now));
          el.querySelector("[data-sw-toggle]")!.textContent = playLabel(p().stopwatch);
        },
      };
    },
  };
  const timer: BarTool = {
    id: "timer", name: tr.timer, icon: ICONS.timer,
    value: (now) => (begun(p().timer) ? left(now) : null), // run out it stays at 00:00, for whoever missed the chime
    running: () => p().timer.since !== null,
    toggle: { label: `${tr.timer}: ${tr.startPause}`, run: toggleTimer },
    panel(el) {
      el.innerHTML = `<span class="tb-big" data-tm></span>
        <div class="tb-actions">${PRESETS.map((m) => `<button type="button" data-preset="${m}">${m}</button>`).join("")}<span>${tr.minutes}</span></div>
        <div class="tb-actions"><button type="button" class="primary" data-tm-toggle></button><button type="button" data-tm-reset aria-label="${tr.timer}: ${tr.reset}" title="${tr.reset}">${ICONS.reset}</button></div>`;
      const presets = [...el.querySelectorAll<HTMLElement>("[data-preset]")];
      for (const b of presets)
        b.addEventListener("click", act(() => {
          pauseClock(p(), "timer", Date.now(), tool());
          setTimer(p(), Number(b.dataset.preset) * 60_000);
        }));
      el.querySelector("[data-tm-toggle]")!.addEventListener("click", toggleTimer);
      el.querySelector("[data-tm-reset]")!.addEventListener("click", act(() => resetClock(p(), "timer", Date.now(), tool())));
      return {
        update(now) {
          const tm = p().timer;
          el.querySelector("[data-tm]")!.textContent = left(now);
          el.querySelector("[data-tm-toggle]")!.textContent = tm.since === null && tm.acc >= tm.duration ? tr.start : playLabel(tm);
          for (const b of presets) b.setAttribute("aria-pressed", String(Number(b.dataset.preset) * 60_000 === (tm.duration || DEFAULT_TIMER_MS)));
        },
      };
    },
  };
  const bar = createBar({
    label: tr.bar, collapse: tr.collapse, expand: tr.expand,
    lead: { tool: auto, word: tr.today, rest: (now) => `${today(now)} ${tr.todayShort}` },
    tools: [stopwatch, timer, ...more],
    collapsed: () => cfg().collapsed,
    setCollapsed(v) {
      cfg().collapsed = v;
      app.save();
    },
  });

  function render() {
    const now = Date.now();
    if (tickTimer(p(), now, tool())) {
      chime();
      bar.flash();
      app.save();
    }
    bar.update(now);
  }

  /** Write running clocks into the log and save. */
  // only write when something changed: an idle tab must not overwrite a tab you are practising in
  let dirty = false;
  function persist() {
    const running = p().stopwatch.since !== null || p().timer.since !== null;
    if (!running && !dirty) return;
    const now = Date.now();
    splitClocks(p(), now, tool());
    p().lastSeen = now;
    dirty = false;
    app.save();
  }

  const onHide = () => document.visibilityState === "hidden" && persist();
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", persist);
  const tick = setInterval(render, 1000);
  const saver = setInterval(persist, SAVE_EVERY_MS);
  render();

  return {
    /** Covers the bar's times (or shows them again). */
    quiet(on: boolean) {
      bar.el.toggleAttribute("data-quiet", on);
    },
    /** Activity in the current tool (answer, beat …); counts only with auto tracking on. */
    ping() {
      if (!cfg().auto) return;
      ping(p(), Date.now(), tool());
      dirty = true;
      render();
    },
    /** Call before switching pages: running clocks are booked to the tool being left. */
    route(prev: string) {
      const now = Date.now();
      pauseAuto(p(), now); // a new tool starts a new phase
      splitClocks(p(), now, prev);
      dirty = true;
      bar.close();
      render();
    },
    /** An explicit pause (Space, Esc, metronome stopped): stop counting now. */
    pauseAuto() {
      pauseAuto(p(), Date.now());
      dirty = true;
      render();
    },
    render,
    destroy() {
      clearInterval(tick);
      clearInterval(saver);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
      void audio?.close();
      bar.destroy();
    },
  };
}
