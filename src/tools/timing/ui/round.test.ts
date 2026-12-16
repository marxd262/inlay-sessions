// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultShared } from "../../../shell/whole";
import type { App } from "../app";
import { defaultState, type Run } from "../data";
import { engine } from "../../../shared/measure/engine";
import { exercisePage, grundPage, roundDeps } from "./round";

/** An AudioContext whose clock is the (faked) performance clock. */
class FakeCtx {
  /** ms the sound reaches the ears after its context time; the browser reports it only once the output runs (0.6 s). */
  static latency = 0;
  state = "running";
  destination = {};
  get currentTime() {
    return performance.now() / 1000;
  }
  resume = () => Promise.resolve();
  close = () => Promise.resolve();
  getOutputTimestamp = () => (performance.now() < 600 && FakeCtx.latency ? { contextTime: 0, performanceTime: 0 } : { contextTime: this.currentTime, performanceTime: performance.now() + FakeCtx.latency });
  createOscillator = () => ({ type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start() {}, stop() {}, onended: null });
  createGain = () => ({ gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n });
}

let root: HTMLElement, cleanup: (() => void) | void, app: App & { quiets: boolean[]; held?: (on: boolean) => void; pings: number };
const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, code: k === " " ? "Space" : `Key${k.toUpperCase()}`, bubbles: true }));
const $ = (sel: string) => root.querySelector<HTMLElement>(sel)!;
const SPB = 750; // 80 BPM
/** The count-in starts 300 ms after Start; beat n (0-based, after the count-in) sounds at 300 + (4 + n) × spb. */
const beatAt = (n: number) => 300 + (4 + n) * SPB;
const tick = (ms: number) => vi.advanceTimersByTime(ms);
/** Plays every beat from the current time on with a key, `off` ms from it, until beat `to` (exclusive). */
function playUntil(from: number, to: number, off = -10) {
  for (let n = from; n < to; n++) {
    tick(beatAt(n) + off - performance.now());
    key("a");
  }
}

function mount(page: typeof grundPage, id?: string, runs: Run[] = []) {
  const st = defaultState();
  st.settings.input = "keys";
  st.runs = runs;
  app = { state: st, shared: defaultShared(), save: vi.fn(() => true), quiets: [], pings: 0 } as never;
  app.quiet = (on) => app.quiets.push(on);
  app.onHold = (cb) => (app.held = cb);
  app.ping = () => app.pings++;
  app.pauseTracking = () => {};
  root = document.createElement("div");
  document.body.replaceChildren(root);
  cleanup = page(root, app, id);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance", "requestAnimationFrame", "cancelAnimationFrame"] });
  roundDeps.audio = () => new FakeCtx() as unknown as AudioContext;
});
afterEach(() => {
  cleanup?.();
  FakeCtx.latency = 0;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a round", () => {
  it("Space starts a round, quiet is on, the input row hides", () => {
    mount(grundPage);
    key(" ");
    expect(app.quiets).toEqual([true]);
    expect($("[data-input]").style.visibility).toBe("hidden");
    expect($("[data-go]").textContent).toContain("Stopp");
  });

  it("Space starts a round even after the tempo stepper was clicked (focus on its button)", () => {
    mount(grundPage);
    const plus = root.querySelector<HTMLButtonElement>('[data-field="bpm"] button:last-of-type')!;
    plus.click();
    plus.focus();
    const e = new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true, cancelable: true });
    plus.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(app.quiets).toEqual([true]);
  });

  it("in a pause nothing on the page changes", () => {
    mount(exercisePage, "p3");
    key(" ");
    playUntil(0, 8);
    tick(beatAt(8) + 100 - performance.now()); // the first silent bar
    tick(20);
    const snap = () => ["[data-bars]", "[data-beats]", ".stage", "[data-raster]"].map((s) => $(s).innerHTML);
    const before = snap();
    expect($(".stage").textContent).toContain("ohne Klick");
    tick(SPB);
    key("a");
    tick(SPB);
    expect(snap()).toEqual(before);
  });

  it("a full Grundbeat stores one run, shows the ruler and four tiles, and ends quiet", () => {
    mount(grundPage);
    key(" ");
    playUntil(0, 32, -12);
    tick(2000);
    expect(app.state.runs).toHaveLength(1);
    const r = app.state.runs[0];
    expect(r).toMatchObject({ ex: "grund", input: "keys", bpm: 80, pass: null });
    expect(r.offs).toHaveLength(32);
    expect(r.ref!.mean).toBeCloseTo(-12, 0);
    expect(root.querySelector(".tm-ruler")).not.toBeNull();
    expect(root.querySelectorAll("[data-result] .stat")).toHaveLength(4);
    expect(app.quiets.at(-1)).toBe(false);
    expect(root.querySelector("[data-bars] .now, [data-beats] .on")).toBeNull(); // nothing claims to be current
    expect(app.save).toHaveBeenCalled();
    expect(app.pings).toBeGreaterThan(30);
  });

  it("P3 shows three tiles: Tempo ohne Klick, Größter Wiedereinstieg, Anschläge", () => {
    mount(exercisePage, "p3");
    key(" ");
    playUntil(0, 80);
    tick(2000);
    const labels = [...root.querySelectorAll("[data-result] .stat-label")].map((e) => e.textContent);
    expect(labels).toEqual(["Tempo ohne Klick", "Größter Wiedereinstieg", "Anschläge"]);
    expect(app.state.runs[0]).toMatchObject({ ex: "p3", pass: true, ownRef: true });
    expect($("[data-count]").textContent).toContain("1 von 3 in Folge");
  });

  it("a Grundbeat with fewer than 24 strokes stores a run without a reference and says so", () => {
    mount(grundPage);
    key(" ");
    playUntil(0, 20);
    tick(beatAt(32) + 2000 - performance.now());
    expect(app.state.runs[0].ref).toBeNull();
    expect($("[data-result]").textContent).toContain("Zu wenige Anschläge erkannt (20 von 32)");
  });

  it.each([
    ["held", () => app.held!(true)],
    ["Space", () => key(" ")],
    ["leaving", () => cleanup?.()],
  ])("%s aborts without storing", (_, abort) => {
    mount(exercisePage, "p3");
    key(" ");
    playUntil(0, 4);
    abort();
    tick(120_000);
    expect(app.state.runs).toHaveLength(0);
    expect(app.quiets.at(-1)).toBe(false);
  });

  it("a pause longer than the idle limit keeps counting as practice", () => {
    mount(exercisePage, "p5");
    key(" ");
    playUntil(0, 4);
    const before = app.pings;
    tick(20_000); // inside the sixteen silent bars (48 s at 80 BPM)
    expect(app.pings).toBeGreaterThan(before);
  });

  it("changing the tempo during a round ends it without storing; a round stores the tempo it was played at", () => {
    mount(grundPage);
    key(" ");
    playUntil(0, 4);
    root.querySelector<HTMLButtonElement>('[data-field="bpm"] button:last-of-type')!.click();
    expect(app.quiets.at(-1)).toBe(false);
    tick(120_000);
    expect(app.state.runs).toHaveLength(0);
  });

  it("the clocks are mapped again once the output reports its latency", () => {
    FakeCtx.latency = 20; // heard 20 ms after the context time, reported only after 0.6 s
    mount(grundPage);
    key(" ");
    playUntil(0, 32, 20); // every stroke exactly when the click is heard
    tick(2000);
    expect(app.state.runs[0].ref!.mean).toBeCloseTo(0, 0);
  });

  it("switching the input after a finished round clears its result", () => {
    mount(grundPage);
    key(" ");
    playUntil(0, 32, -12);
    tick(2000);
    expect(root.querySelector(".tm-ruler")).not.toBeNull();
    $('[data-input-mode] [data-mode="mouse"]').click();
    expect($("[data-result]").innerHTML).toBe("");
    expect(root.querySelector(".tm-ruler")).toBeNull();
  });
  it("changing the tempo after a finished round clears its result", () => {
    mount(grundPage);
    key(" ");
    playUntil(0, 32, -12);
    tick(2000);
    expect($("[data-result]").innerHTML).not.toBe("");
    root.querySelector<HTMLButtonElement>('[data-field="bpm"] button:last-of-type')!.click();
    expect($("[data-result]").innerHTML).toBe("");
    expect(root.querySelector(".tm-ruler")).toBeNull();
  });
  it("R repeats a finished round", () => {
    mount(grundPage);
    key(" ");
    tick(beatAt(32) + 2000);
    expect(app.state.runs).toHaveLength(1);
    key("r");
    expect(app.quiets.at(-1)).toBe(true);
  });
});

describe("the head", () => {
  it("the reference line names today's Grundbeat, or the fallback with a link", () => {
    mount(exercisePage, "p3");
    expect($("[data-ref]").textContent).toContain("Noch kein passender Grundbeat heute");
    expect($("[data-ref] a").getAttribute("href")).toBe("#/timing/grundbeat");
    cleanup?.();
    mount(exercisePage, "p3", [{ ts: Date.now() - 1000, ex: "grund", bpm: 80, input: "keys", offs: [], ref: { mean: -12, sd: 9 }, ownRef: false, pass: null }]);
    expect($("[data-ref]").textContent).toContain("12 ms früh ±9 ms");
  });

  it("the tempo, the input and the count rule are saved in settings", () => {
    mount(exercisePage, "p3");
    root.querySelector<HTMLButtonElement>('[data-field="bpm"] button:last-of-type')!.click();
    expect(app.state.settings.bpm).toBe(85);
    root.querySelector<HTMLButtonElement>('[data-input-mode] [data-mode="mouse"]')!.click();
    expect(app.state.settings.input).toBe("mouse");
    const rule = root.querySelector<HTMLSelectElement>("[data-rule]")!;
    rule.value = "total";
    rule.dispatchEvent(new Event("change"));
    expect(app.state.settings.inARow.p3).toBe(false);
  });

  it("the guitar's input row shows only with the guitar", () => {
    mount(grundPage);
    expect($("[data-input]").hidden).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-input-mode] [data-mode="guitar"]')!.click();
    expect($("[data-input]").hidden).toBe(false);
  });

  it("leaving the page closes the guitar input even after switching to the mouse", () => {
    const close = vi.spyOn(engine, "close");
    mount(grundPage);
    root.querySelector<HTMLButtonElement>('[data-input-mode] [data-mode="guitar"]')!.click();
    root.querySelector<HTMLButtonElement>('[data-input-mode] [data-mode="mouse"]')!.click();
    close.mockClear();
    cleanup?.();
    expect(close).toHaveBeenCalled();
  });

  it.each(["p9", "toString", "grund"])("an unknown exercise (%s) shows a line and a way back", (id) => {
    mount(exercisePage, id);
    expect(root.textContent).toContain("Diese Übung gibt es nicht.");
    expect(root.querySelector('a[href="#/timing"]')).not.toBeNull();
  });
});
