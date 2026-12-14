// The metronome page: sound, count-in and volume; the stage (big tempo, beat dots, mode readout, start); the rhythm
// pattern editor; the mode's fields. Laid out in the toolkit's design; the behaviour is the old app's.
import { ICON } from "../../../shared/icons";
import { esc, kbd } from "../../../shared/fmt";
import { quickListOpen, stepper } from "../../../shared/stepper";
import type { ToolCtx } from "../../../shell/types";
import {
  bpmFromTapTimestamps, buildPresetLevels, clampBpm, clampBpmPercent, clampCountIn, clampPatternBeats, clampPatternDivision,
  clampPositiveInt, computeEffectiveBpm, cyclePatternLevel, patternSlotCount, patternVerticalNeighbor, PATTERN_PRESETS,
  presetByName, presetForPattern, resizePatternLevels,
} from "../core/logic";
import { type BeatView, createPlayer } from "../core/player";
import type { MetronomeState, Mode } from "../data";
import { type PresetName, t } from "./i18n";

/** The mark: a metronome's pendulum over its base. */
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l4 18H5z"/><path d="M12 17l5-10"/></svg>`;
export const logoMark = (size: number) => MARK.replace("<svg ", `<svg width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false" `);

export type App = Pick<ToolCtx<MetronomeState>, "state" | "shared" | "save"> & Partial<Omit<ToolCtx<MetronomeState>, "state" | "shared" | "save">>;
const ROUTE: Record<Mode, string> = { metronom: "#/metronome", ramp: "#/metronome/ramp", practice: "#/metronome/practice" };
const QUICK = {
  bpm: [40, 60, 80, 100, 120, 140, 160, 180, 200], percent: [50, 70, 85, 100, 115, 130], deltaPercent: [20, 35, 50, 65, 80],
  scaleAmount: [1, 2, 3, 5, 10], bars: [1, 2, 4, 8], breakBeats: [2, 4, 8, 16], countIn: [0, 1, 2, 4, 8],
  patternBeats: [2, 3, 4, 5, 6, 7, 8, 12, 16], patternDivision: [1, 2, 3, 4, 5, 6, 8],
};
const LEVEL_CLASS = ["lvl-muted", "lvl-quiet", "lvl-normal", "lvl-accent"];
const TAP_RESET_MS = 2000, TAP_KEEP = 8;
const upTo64 = (v: number, d: number) => Math.min(64, clampPositiveInt(v, d));

// one AudioContext for every visit: browsers allow only a few, and it starts on the first Start (a user gesture)
let audioCtx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (audioCtx) return audioCtx;
  const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
  try {
    audioCtx = Ctor ? new Ctor() : null;
  } catch {
    audioCtx = null;
  }
  return audioCtx;
}

export const metronomePage = (mode: Mode) => (root: HTMLElement, app: App): (() => void) => {
  const T = t(), s = app.state;
  root.innerHTML = `<a class="back" href="#/">${ICON.arrowLeft} ${T.shellName}</a>
    <header class="home-head"><h1 class="wordmark">${logoMark(24)}${T.toolName}</h1></header>
    <nav class="tabs" aria-label="${T.modesLabel}">${(Object.keys(ROUTE) as Mode[]).map((m) => `<a href="${ROUTE[m]}"${m === mode ? ' aria-current="page"' : ""}>${T.modes[m]}</a>`).join("")}</nav>
    <div class="met-top">
      <div class="field"><label for="met-sound">${T.sound}</label><select id="met-sound" data-sound>${(["click", "beep", "wood"] as const).map((k) => `<option value="${k}"${k === s.sound ? " selected" : ""}>${T.sounds[k]}</option>`).join("")}</select></div>
      <div data-slot-countin></div>
      <div class="field met-volume"><label for="met-volume">${T.volume}</label><span class="met-volume-row"><input id="met-volume" type="range" min="0" max="100" step="1" data-volume value="${s.volume}"><span data-volume-value>${s.volume} %</span></span></div>
    </div>
    <section class="met-stage">
      <div class="met-hero"><span class="met-flash" data-flash aria-hidden="true"></span><b data-hero>–</b><span data-hero-label>${T.bpm}</span></div>
      <div class="met-dots" data-dots aria-hidden="true"></div>
      <p class="met-readout" data-readout ${mode === "ramp" ? "" : "hidden"}></p>
      <p class="met-readout" data-segments ${mode === "practice" ? "" : "hidden"}>${T.segments.map((x, i) => `<span data-seg="${i}">${x}</span>`).join(" – ")}</p>
      <button type="button" class="primary met-start" data-start>${T.start}</button>
      <p class="msg" data-note role="status" hidden></p>
      <p class="data-note" data-keys>${T.keys(kbd)}</p>
    </section>
    <section class="met-pattern" aria-label="${T.pattern.title}">
      <div class="met-pattern-head">
        <div class="field"><label for="met-preset">${T.pattern.preset}</label><select id="met-preset" data-preset></select></div>
        <div data-slot-beats></div><div data-slot-division></div>
        <span class="met-meta" data-slot-count></span>
        <button type="button" class="quiet" data-pattern-toggle aria-controls="met-pattern-body"></button>
      </div>
      <div id="met-pattern-body" data-pattern-body>
        <div class="met-grid" data-grid role="group" aria-label="${T.pattern.grid}"></div>
        <p class="met-legend">${T.pattern.levels.map((n, i) => `<span><span class="met-swatch ${LEVEL_CLASS[i]}" aria-hidden="true"></span>${n}</span>`).join("")} <span class="data-note">${T.pattern.hint}</span></p>
      </div>
    </section>
    <section class="met-fields" data-fields></section>`;
  const $ = <E extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  let raf = 0, playheadSlot = -1, countingIn = false, focusIndex = 0;
  let taps: number[] = [];

  // ---- tempo shown when stopped, and the fields
  const idleBpm = () => (mode === "ramp" ? clampBpm(s.ramp.startBpm) : mode === "practice" ? s.practice.baseBpm : computeEffectiveBpm(s.metronome.bpm, s.metronome.percent));
  const showHero = (bpm: number, label = T.bpm) => {
    $("[data-hero]").textContent = String(bpm);
    $("[data-hero-label]").textContent = label;
  };
  const renderDots = (n: number) => ($("[data-dots]").innerHTML = Array.from({ length: n }, () => "<span></span>").join(""));
  const showSegment = (i: number) => root.querySelectorAll<HTMLElement>("[data-seg]").forEach((el) => el.toggleAttribute("data-on", Number(el.dataset.seg) === i));
  const showRamp = (current?: number, held = false) =>
    ($("[data-readout]").textContent = current === undefined ? `${clampBpm(s.ramp.startBpm)} ${T.rampTo(clampBpm(s.ramp.stopBpm))}` : `${current} BPM${held ? ` · ${T.rampHeld}` : ""}`);
  const idle = () => {
    showHero(idleBpm());
    renderDots(s.pattern.beats);
    showRamp();
    showSegment(0);
  };
  const changed = () => {
    app.save();
    if (!player.playing()) idle();
  };

  const field = (name: string, o: Omit<Parameters<typeof stepper>[0], "id">) => {
    const st = stepper({ ...o, id: `met-${name}` });
    st.el.dataset.field = name;
    return st;
  };
  const tapFor = (set: (bpm: number) => void) => ({
    label: T.tap,
    title: T.tapHint,
    onClick() {
      const now = Date.now();
      if (taps.length && now - taps[taps.length - 1] > TAP_RESET_MS) taps = [];
      taps = [...taps, now].slice(-TAP_KEEP);
      const bpm = bpmFromTapTimestamps(taps);
      if (bpm !== null) set(bpm);
    },
  });
  const bpmField = (name: string, label: string, get: () => number, put: (v: number) => void) => {
    const f = field(name, { label, value: get(), clamp: clampBpm, steps: [1, 5], quick: QUICK.bpm, quickLabel: T.quickSelect, range: { min: 20, max: 400 }, onChange: (v) => (put(v), changed()), extra: tapFor((v) => (put(v), f.set(v), changed())) });
    return f;
  };

  // ---- the mode's fields; `main` is the tempo the arrow keys change
  const fields = $("[data-fields]");
  let main: { set(v: number): void; get(): number; put(v: number): void };
  if (mode === "metronom") {
    const bpm = bpmField("bpm", T.fields.bpm, () => s.metronome.bpm, (v) => (s.metronome.bpm = v));
    const pct = field("percent", { label: T.fields.percent, value: s.metronome.percent, clamp: clampBpmPercent, steps: [1, 5], quick: QUICK.percent, quickLabel: T.quickSelect, range: { min: 50, max: 150 }, onChange: (v) => ((s.metronome.percent = v), changed()) });
    fields.append(bpm.el, pct.el);
    main = { ...bpm, put: (v) => (s.metronome.bpm = v) };
  } else if (mode === "ramp") {
    const start = bpmField("startBpm", T.fields.startBpm, () => s.ramp.startBpm, (v) => (s.ramp.startBpm = v));
    const stop = bpmField("stopBpm", T.fields.stopBpm, () => s.ramp.stopBpm, (v) => (s.ramp.stopBpm = v));
    const modeSel = document.createElement("div");
    modeSel.className = "field"; // title above, like the steppers next to it
    modeSel.innerHTML = `<label for="scale-mode">${T.fields.scaleMode}</label><select id="scale-mode" data-scale-mode><option value="percent">${T.fields.scalePercent}</option><option value="fixed">${T.fields.scaleFixed}</option></select>`;
    const sel = modeSel.querySelector("select")!;
    sel.value = s.ramp.scaleMode;
    sel.addEventListener("change", () => ((s.ramp.scaleMode = sel.value === "fixed" ? "fixed" : "percent"), changed()));
    const amount = field("scaleAmount", { label: T.fields.scaleAmount, value: s.ramp.scaleAmount, decimals: 1, clamp: (v) => (Number.isFinite(v) && v > 0 ? Math.min(100, Math.round(v * 10) / 10) : 2), steps: [0.1], quick: QUICK.scaleAmount, quickLabel: T.quickSelect, onChange: (v) => ((s.ramp.scaleAmount = v), changed()) });
    const bars = field("stepBars", { label: T.fields.stepBars, value: s.ramp.stepBars, clamp: (v) => upTo64(v, 4), steps: [1], quick: QUICK.bars, quickLabel: T.quickSelect, onChange: (v) => ((s.ramp.stepBars = v), changed()) });
    fields.append(start.el, stop.el, modeSel, amount.el, bars.el);
    main = { ...stop, put: (v) => (s.ramp.stopBpm = v) }; // the arrows move the target: a running ramp sets off towards it
  } else {
    const base = bpmField("baseBpm", T.fields.baseBpm, () => s.practice.baseBpm, (v) => (s.practice.baseBpm = v));
    const delta = field("deltaPercent", { label: T.fields.deltaPercent, value: s.practice.deltaPercent, clamp: (v) => (Number.isFinite(v) ? Math.min(90, Math.max(10, Math.round(v))) : 50), steps: [1, 5], quick: QUICK.deltaPercent, quickLabel: T.quickSelect, range: { min: 10, max: 90 }, onChange: (v) => ((s.practice.deltaPercent = v), changed()) });
    const bars = field("barsPerPhase", { label: T.fields.barsPerPhase, value: s.practice.barsPerPhase, clamp: (v) => upTo64(v, 1), steps: [1], quick: QUICK.bars, quickLabel: T.quickSelect, onChange: (v) => ((s.practice.barsPerPhase = v), changed()) });
    const brk = field("breakBeats", { label: T.fields.breakBeats, value: s.practice.breakBeats, clamp: (v) => upTo64(v, 4), steps: [1], quick: QUICK.breakBeats, quickLabel: T.quickSelect, onChange: (v) => ((s.practice.breakBeats = v), changed()) });
    fields.append(base.el, delta.el, bars.el, brk.el);
    main = { ...base, put: (v) => (s.practice.baseBpm = v) };
  }
  const countIn = field("countIn", { label: T.countIn, value: s.countInBeats, clamp: (v) => clampCountIn(v, 0), steps: [1], quick: QUICK.countIn, quickLabel: T.quickSelect, onChange: (v) => ((s.countInBeats = v), app.save()) });
  $("[data-slot-countin]").replaceWith(countIn.el);

  // ---- sound and volume
  const sound = $<HTMLSelectElement>("[data-sound]");
  sound.addEventListener("change", () => ((s.sound = sound.value === "beep" || sound.value === "wood" ? sound.value : "click"), app.save()));
  const volume = $<HTMLInputElement>("[data-volume]");
  volume.addEventListener("input", () => {
    s.volume = Math.min(100, Math.max(0, Math.round(Number(volume.value)) || 0));
    $("[data-volume-value]").textContent = `${s.volume} %`;
    app.save();
  });

  // ---- the rhythm pattern
  const presetSel = $<HTMLSelectElement>("[data-preset]");
  const beatsField = field("beats", { label: T.pattern.beats, value: s.pattern.beats, clamp: clampPatternBeats, steps: [1], quick: QUICK.patternBeats, quickLabel: T.quickSelect, onChange: (v) => resize(v, s.pattern.division) });
  const divField = field("division", { label: T.pattern.division, value: s.pattern.division, clamp: clampPatternDivision, steps: [1], quick: QUICK.patternDivision, quickLabel: T.quickSelect, onChange: (v) => resize(s.pattern.beats, v) });
  $("[data-slot-beats]").replaceWith(beatsField.el);
  $("[data-slot-division]").replaceWith(divField.el);
  const showPreset = () => {
    const custom = presetByName(s.pattern.preset) === null;
    presetSel.innerHTML = (custom ? `<option value="custom">${T.pattern.custom}</option>` : "") +
      PATTERN_PRESETS.map((p) => `<option value="${p.name}">${p.glyph} ${esc(T.presets[p.name as PresetName])}</option>`).join("");
    presetSel.value = custom ? "custom" : s.pattern.preset;
  };
  const slotLabel = (i: number) => {
    const d = s.pattern.division;
    return T.pattern.slot(Math.floor(i / d) + 1, (i % d) + 1, T.pattern.levels[s.pattern.levels[i]]);
  };
  const grid = $("[data-grid]");
  const renderGrid = () => {
    const { beats, division } = s.pattern;
    focusIndex = Math.min(focusIndex, patternSlotCount(beats, division) - 1);
    grid.innerHTML = Array.from({ length: beats }, (_, b) =>
      `<div class="met-beat">${Array.from({ length: division }, (_, k) => {
        const i = b * division + k;
        return `<button type="button" class="met-slot ${LEVEL_CLASS[s.pattern.levels[i]]}" data-slot="${i}" tabindex="${i === focusIndex ? 0 : -1}" aria-label="${slotLabel(i)}"></button>`;
      }).join("")}</div>`).join("");
    $("[data-slot-count]").textContent = T.pattern.slots(patternSlotCount(beats, division));
    playheadSlot = -1;
  };
  const patternChanged = () => {
    s.pattern.preset = presetForPattern(s.pattern);
    player.patternChanged();
    showPreset();
    app.save();
    if (!player.playing()) renderDots(s.pattern.beats);
  };
  function resize(beats: number, division: number) {
    s.pattern.levels = resizePatternLevels(s.pattern.levels, s.pattern.beats, s.pattern.division, beats, division);
    s.pattern.beats = beats;
    s.pattern.division = division;
    renderGrid();
    patternChanged();
  }
  presetSel.addEventListener("change", () => {
    const p = presetByName(presetSel.value);
    if (!p) return;
    s.pattern = { beats: s.pattern.beats, division: p.division, preset: p.name, levels: buildPresetLevels(s.pattern.beats, p) };
    divField.set(p.division);
    renderGrid();
    patternChanged();
  });
  const setLevel = (i: number, dir: number) => {
    s.pattern.levels[i] = cyclePatternLevel(s.pattern.levels[i], dir);
    const el = grid.querySelector<HTMLElement>(`[data-slot="${i}"]`)!;
    el.className = `met-slot ${LEVEL_CLASS[s.pattern.levels[i]]}`;
    el.setAttribute("aria-label", slotLabel(i));
    patternChanged();
  };
  const focusSlot = (i: number) => {
    const n = patternSlotCount(s.pattern.beats, s.pattern.division);
    focusIndex = Math.max(0, Math.min(n - 1, i));
    grid.querySelectorAll<HTMLElement>("[data-slot]").forEach((el) => (el.tabIndex = Number(el.dataset.slot) === focusIndex ? 0 : -1));
    grid.querySelector<HTMLElement>(`[data-slot="${focusIndex}"]`)?.focus();
  };
  /** Beat blocks per line as laid out (they wrap): what "the slot below" means. */
  const beatsPerLine = () => {
    const blocks = [...grid.querySelectorAll<HTMLElement>(".met-beat")];
    const top = blocks[0]?.offsetTop ?? 0;
    return Math.max(1, blocks.filter((b) => b.offsetTop === top).length);
  };
  // the slot that has the focus (tab, click, a script) is where the arrow keys start from
  grid.addEventListener("focusin", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-slot]");
    if (el) focusIndex = Number(el.dataset.slot);
  });
  grid.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-slot]");
    if (!el) return;
    focusIndex = Number(el.dataset.slot);
    setLevel(focusIndex, (e as MouseEvent).shiftKey ? -1 : 1);
  });
  grid.addEventListener("keydown", (e) => {
    const i = focusIndex, { division, beats } = s.pattern;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") focusSlot(i + (e.key === "ArrowRight" ? 1 : -1));
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") focusSlot(patternVerticalNeighbor(i, division, beats, beatsPerLine(), e.key === "ArrowDown" ? 1 : -1));
    else if (e.key === "Enter" || e.key === " ") setLevel(i, e.shiftKey ? -1 : 1);
    else if (e.key === "Home") focusSlot(0);
    else if (e.key === "End") focusSlot(patternSlotCount(beats, division) - 1);
    else return;
    e.preventDefault();
  });
  const toggle = $<HTMLButtonElement>("[data-pattern-toggle]");
  const showOpen = () => {
    $("[data-pattern-body]").hidden = !s.patternEditorOpen;
    toggle.textContent = s.patternEditorOpen ? T.pattern.hide : T.pattern.show;
    toggle.setAttribute("aria-expanded", String(s.patternEditorOpen));
  };
  toggle.addEventListener("click", () => ((s.patternEditorOpen = !s.patternEditorOpen), showOpen(), app.save()));

  // ---- playing
  const note = $("[data-note]");
  const startBtn = $<HTMLButtonElement>("[data-start]");
  const onBeat = (b: BeatView) => {
    app.ping?.();
    if (b.kind === "countin") showHero(b.countIn!, T.countingIn);
    else {
      if (countingIn) (countingIn = false), renderDots(b.dots);
      showHero(b.bpm);
      if (b.ramp) showRamp(b.ramp.currentBpm, b.ramp.direction === null);
      if (b.practiceSegment !== undefined) showSegment(b.practiceSegment);
    }
    if ($("[data-dots]").children.length !== b.dots) renderDots(b.dots);
    const dots = $("[data-dots]").children;
    for (let i = 0; i < dots.length; i++) dots[i].toggleAttribute("data-on", i === b.dot);
    dots[b.dot]?.toggleAttribute("data-accent", b.accent);
    const flash = $("[data-flash]");
    flash.removeAttribute("data-beat");
    void flash.offsetWidth; // restart the flash animation
    flash.setAttribute("data-beat", b.accent ? "accent" : "");
  };
  const showStopped = () => {
    cancelAnimationFrame(raf);
    grid.querySelector("[data-playhead]")?.removeAttribute("data-playhead");
    playheadSlot = -1;
    countingIn = false;
    startBtn.textContent = T.start;
    startBtn.setAttribute("aria-pressed", "false");
    idle();
  };
  const player = createPlayer({
    ctx: audio, state: () => s, mode, onBeat,
    onBlocked: () => {
      note.textContent = T.audioBlocked;
      note.hidden = false;
      showStopped();
    },
  });
  const playhead = () => {
    raf = requestAnimationFrame(playhead);
    const slot = audioCtx ? player.slotAt(audioCtx.currentTime) : -1;
    if (slot === playheadSlot) return;
    grid.querySelector("[data-playhead]")?.removeAttribute("data-playhead");
    if (slot >= 0) grid.querySelector(`[data-slot="${slot}"]`)?.setAttribute("data-playhead", "");
    playheadSlot = slot;
  };
  const start = () => {
    if (!player.start()) {
      note.textContent = T.audioBlocked;
      note.hidden = false;
      return;
    }
    note.hidden = true;
    if (s.lastMode !== mode) {
      s.lastMode = mode; // the start page's tile goes on here
      app.save();
    }
    startBtn.textContent = T.stop;
    startBtn.setAttribute("aria-pressed", "true");
    const n = player.countIn();
    countingIn = n > 0;
    if (countingIn) (renderDots(n), showHero(n, T.countingIn));
    raf = requestAnimationFrame(playhead);
  };
  const stop = () => {
    player.stop();
    app.pauseTracking?.();
    showStopped();
  };
  startBtn.addEventListener("click", () => (player.playing() ? stop() : start()));
  app.onHold?.((held) => held && player.playing() && stop()); // the tuner would hear it

  // ---- keys: space starts and stops, up and down change the main tempo (not while typing or in the grid)
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || quickListOpen()) return;
    const el = document.activeElement as HTMLElement | null;
    if (el && (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || el.closest(".met-pattern"))) return;
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      return void (player.playing() ? stop() : start());
    }
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const v = clampBpm(main.get() + (e.shiftKey ? 5 : 1) * (e.key === "ArrowUp" ? 1 : -1));
    main.put(v);
    main.set(v);
    changed();
  };
  document.addEventListener("keydown", onKey);
  // a button clicked with the mouse lets go of the focus, so space plays instead of pressing it again (the old app's rule)
  root.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b && e.detail !== 0) b.blur();
  });

  showPreset();
  renderGrid();
  showOpen();
  idle();
  return () => {
    document.removeEventListener("keydown", onKey);
    player.stop();
    cancelAnimationFrame(raf);
  };
};
