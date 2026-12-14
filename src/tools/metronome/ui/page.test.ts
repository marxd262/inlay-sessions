// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultShared } from "../../../shell/whole";
import { defaultState, type MetronomeState, type Mode } from "../data";
import { setLocale } from "./i18n";
import { metronomePage } from "./page";

const audio = vi.hoisted(() => ({ started: [] as number[], now: 0, state: "running", resume: async () => {} }));
class FakeAudioContext {
  get state() { return audio.state; }
  destination = {};
  get currentTime() { return audio.now; }
  resume = () => audio.resume();
  createOscillator() {
    return { type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start: (t: number) => audio.started.push(t), stop() {} };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n };
  }
}

let leave: (() => void) | void;
function mount(mode: Mode = "metronom", patch: (s: MetronomeState) => void = () => {}) {
  const state = defaultState();
  patch(state);
  const app = { state, shared: defaultShared(), save: vi.fn(() => true), ping: vi.fn(), pauseTracking: vi.fn(), hold: (_: boolean) => {}, onHold: (cb: (on: boolean) => void) => void (app.hold = cb) };
  const root = document.createElement("div");
  document.body.append(root);
  leave = metronomePage(mode)(root, app);
  const $ = <E extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<E>(sel)!;
  return { app, root, $ };
}
const key = (k: string, o: KeyboardEventInit = {}) => document.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: k === " " ? "Space" : k, bubbles: true, ...o }));
const run = (sec: number) => {
  for (let t = 0; t < sec; t += 0.01) {
    audio.now += 0.01;
    vi.advanceTimersByTime(10);
  }
};

beforeEach(() => {
  setLocale("de");
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  audio.started = [];
  audio.now = 0;
  audio.state = "running";
  audio.resume = async () => {};
});
afterEach(() => {
  leave?.();
  leave = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("the metronome page", () => {
  it("the tuner silences it: it would hear the click; it does not start again by itself", () => {
    const { app } = mount();
    app.hold(true);
    expect(app.pauseTracking).not.toHaveBeenCalled(); // it was not playing
    app.hold(false);
    key(" ");
    run(1);
    expect(audio.started.length).toBeGreaterThan(0);
    app.hold(true);
    audio.started = [];
    run(2);
    app.hold(false);
    run(2);
    expect(audio.started).toEqual([]);
  });
  it("start and stop by button and space; it clicks while playing; practice time is pinged", () => {
    const { app, $ } = mount();
    const btn = $<HTMLButtonElement>("[data-start]");
    expect(btn.textContent).toBe("Start");
    btn.click();
    expect(btn.textContent).toBe("Stopp");
    run(1.2);
    expect(audio.started.length).toBeGreaterThan(1);
    expect(app.ping).toHaveBeenCalled();
    key(" ");
    expect(btn.textContent).toBe("Start");
    expect(app.pauseTracking).toHaveBeenCalled();
    const n = audio.started.length;
    run(1);
    expect(audio.started.length).toBe(n);
    key(" ");
    expect(btn.textContent).toBe("Stopp");
  });

  it("starting stores the mode as the one used last (the start page's tile goes on there)", () => {
    const { app, $ } = mount("ramp");
    expect(app.state.lastMode).toBeNull();
    $<HTMLButtonElement>("[data-start]").click();
    expect(app.state.lastMode).toBe("ramp");
    expect(app.save).toHaveBeenCalled();
  });

  it("ramp: the step kind is a field like the others, its title above it", () => {
    const { $ } = mount("ramp");
    const sel = $<HTMLSelectElement>("[data-scale-mode]");
    const field = sel.closest(".field")!;
    expect(field).not.toBeNull();
    const label = field.querySelector<HTMLLabelElement>(":scope > label")!;
    expect([label.textContent, label.htmlFor]).toEqual(["Schritt", sel.id]);
  });

  it("every control has its title above it: sound, volume and preset are fields like the steppers", () => {
    const { $ } = mount();
    for (const [sel, title] of [["[data-sound]", "Klang"], ["[data-volume]", "Lautstärke"], ["[data-preset]", "Vorlage"]] as const) {
      const control = $(sel);
      const label = control.closest(".field")?.querySelector<HTMLLabelElement>(":scope > label");
      expect([label?.textContent, label?.htmlFor], sel).toEqual([title, control.id]);
    }
    expect($("[data-volume-value]").textContent).toBe("80 %");
  });

  it("the keys are shown as keycaps", () => {
    const { $ } = mount();
    expect([...$("[data-keys]").querySelectorAll(".kbd")].map((k) => k.textContent)).toEqual(["Leertaste", "↑", "↓", "Shift"]);
    expect($("[data-keys]").textContent).toContain("Start/Stopp");
  });

  it("space does nothing while an input has the focus", () => {
    const { $ } = mount();
    $<HTMLInputElement>("[data-field=bpm] input[type=number]").focus();
    key(" ");
    expect($("[data-start]").textContent).toBe("Start");
  });

  it("arrow keys change the mode's main tempo (shift: 5); in the ramp it is the target", () => {
    const { app, $ } = mount();
    key("ArrowUp");
    key("ArrowUp", { shiftKey: true });
    expect(app.state.metronome.bpm).toBe(126);
    expect($("[data-hero]").textContent).toBe("126");
    expect(app.save).toHaveBeenCalled();
    leave!();
    const r = mount("ramp");
    key("ArrowDown");
    expect(r.app.state.ramp.stopBpm).toBe(139);
  });

  it("the grid: a click moves a slot up a level, shift-click down; keys move and change it", () => {
    const { app, $, root } = mount("metronom", (s) => (s.pattern = { beats: 2, division: 2, preset: "eighths", levels: [3, 1, 2, 1] }));
    const slot = (i: number) => root.querySelector<HTMLButtonElement>(`[data-slot="${i}"]`)!;
    slot(1).click();
    expect(app.state.pattern.levels).toEqual([3, 2, 2, 1]);
    expect(app.state.pattern.preset).toBe("custom");
    slot(1).dispatchEvent(new MouseEvent("click", { shiftKey: true, bubbles: true }));
    expect(app.state.pattern.levels[1]).toBe(1);
    expect(app.state.pattern.preset).toBe("eighths");
    slot(0).focus();
    slot(0).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).toBe(slot(1));
    slot(1).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(app.state.pattern.levels[1]).toBe(2);
    expect(slot(1).getAttribute("aria-label")).toBe("Schlag 1, Feld 2: normal");
    expect($("[data-slot-count]").textContent).toBe("4 Felder");
  });

  it("after a mouse click on a slot, space starts playing instead of changing the slot (the old app's blur on click)", () => {
    const { app, $, root } = mount("metronom", (s) => (s.pattern = { beats: 2, division: 2, preset: "eighths", levels: [3, 1, 2, 1] }));
    const slot = root.querySelector<HTMLButtonElement>('[data-slot="1"]')!;
    slot.focus(); // a browser focuses the button it clicks
    slot.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(app.state.pattern.levels[1]).toBe(2);
    key(" ");
    expect($("[data-start]").textContent).toBe("Stopp");
    expect(app.state.pattern.levels[1]).toBe(2);
  });

  it("a preset sets division and levels; more beats keep the levels already set", () => {
    const { app, $ } = mount();
    const preset = $<HTMLSelectElement>("[data-preset]");
    preset.value = "gallop";
    preset.dispatchEvent(new Event("change"));
    expect(app.state.pattern).toEqual({ beats: 4, division: 4, preset: "gallop", levels: [3, 1, 1, 0, 2, 1, 1, 0, 2, 1, 1, 0, 2, 1, 1, 0] });
    $<HTMLButtonElement>("[data-field=beats] [data-step='1']").click();
    expect(app.state.pattern.beats).toBe(5);
    expect(app.state.pattern.levels.slice(0, 16)).toEqual([3, 1, 1, 0, 2, 1, 1, 0, 2, 1, 1, 0, 2, 1, 1, 0]);
    expect(app.state.pattern.levels).toHaveLength(20);
  });

  it("the mode's fields, count-in, sound and volume are stored", () => {
    const { app, $ } = mount("practice");
    $<HTMLButtonElement>("[data-field=deltaPercent] [data-step='5']").click();
    $<HTMLButtonElement>("[data-field=countIn] [data-step='1']").click();
    const sound = $<HTMLSelectElement>("[data-sound]");
    sound.value = "beep";
    sound.dispatchEvent(new Event("change"));
    expect(app.state.practice.deltaPercent).toBe(55);
    expect(app.state.countInBeats).toBe(1);
    expect(app.state.sound).toBe("beep");
    expect($("[data-segments]").textContent).toBe("Langsam – Pause – Schnell – Pause"); // sentence case, not shouted
  });

  it("tap tempo sets the tempo from the taps", () => {
    const { app, $ } = mount();
    const tap = $<HTMLButtonElement>("[data-field=bpm] [data-extra]");
    for (let i = 0; i < 4; i++) {
      tap.click();
      vi.advanceTimersByTime(500);
    }
    expect(app.state.metronome.bpm).toBe(120);
    vi.advanceTimersByTime(2500); // a pause of more than 2 s starts a new series (the old app's rule)
    for (let i = 0; i < 4; i++) {
      tap.click();
      vi.advanceTimersByTime(600);
    }
    expect(app.state.metronome.bpm).toBe(100);
  });

  it("count-in: the big number counts down", () => {
    const { $ } = mount("metronom", (s) => (s.countInBeats = 2));
    $<HTMLButtonElement>("[data-start]").click();
    expect($("[data-hero]").textContent).toBe("2");
    expect($("[data-hero-label]").textContent).toBe("Einzählen");
    run(0.7);
    expect($("[data-hero]").textContent).toBe("1");
    run(0.6);
    expect($("[data-hero]").textContent).toBe("120");
  });

  it("audio the browser will not start: a hint, the button back on Start, no clicks", async () => {
    const { $ } = mount();
    audio.state = "suspended";
    audio.resume = () => Promise.reject(new Error("not allowed"));
    $<HTMLButtonElement>("[data-start]").click();
    await Promise.resolve();
    await Promise.resolve();
    expect($("[data-note]").hidden).toBe(false);
    expect($("[data-note]").textContent).toContain("Der Ton ist nicht gestartet");
    expect($("[data-start]").textContent).toBe("Start");
    const n = audio.started.length;
    run(1);
    expect(audio.started.length).toBe(n);
  });

  it("leaving the page stops it at once", () => {
    const { $ } = mount();
    $<HTMLButtonElement>("[data-start]").click();
    run(0.3);
    leave!();
    leave = undefined;
    const n = audio.started.length;
    run(1);
    expect(audio.started.length).toBe(n);
  });
});
