// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultShared } from "../../shell/whole";
import type { StoredAttempt, VibratoState } from "./data";
import { EXERCISES } from "./exercises/config";
import { vibratoTool } from "./tool";
import { ORDER } from "./ui/exercises";
import { exercisePage, exercisesPage } from "./ui/exercises";
import { freePage } from "./ui/free";

const run = (ex: string, ts: number, pass = true): StoredAttempt => ({ ts, ex, bpm: 60, pass, issue: null, notes: [] });
const passAll = (st: VibratoState, ids: string[]) => {
  for (const id of ids) for (let i = 0; i < EXERCISES[id].passRule.count; i++) st.attempts.push(run(id, st.attempts.length + 1));
};

afterEach(() => vibratoTool.setLocale!("de", "en"));

describe("Inlay Vibrato Coach as a tool", () => {
  it("names its routes and practice areas", () => {
    expect(vibratoTool.id).toBe("vibrato");
    expect(vibratoTool.text().name).toBe("Inlay Vibrato Coach");
    expect(Object.keys(vibratoTool.routes).sort()).toEqual(["", "fortschritt", "fortschritt/zeit", "frei", "uebung", "uebungen"]);
    expect(["uebungen", "uebung", "frei", "fortschritt", "fortschritt/zeit", ""].map(vibratoTool.area)).toEqual(["uebungen", "uebungen", "frei", "other", "other", "other"]);
    expect(vibratoTool.text().areas).toEqual({ uebungen: "Übungen", frei: "Frei spielen" });
    vibratoTool.setLocale!("en", "en");
    expect(vibratoTool.text().areas).toEqual({ uebungen: "Exercises", frei: "Free play" });
  });

  it("the tile names the next exercise not yet passed, or that all are passed", () => {
    const st = vibratoTool.data.defaults() as VibratoState, shared = defaultShared();
    const first = EXERCISES[ORDER[0]], second = EXERCISES[ORDER[1]];
    expect(vibratoTool.summary!(st, shared)).toBe(`Weiter: ${first.step} ${first.title.de}`);
    passAll(st, [ORDER[0]]);
    expect(vibratoTool.summary!(st, shared)).toBe(`Weiter: ${second.step} ${second.title.de}`);
    passAll(st, ORDER);
    expect(vibratoTool.summary!(st, shared)).toBe("Alle Übungen bestanden");
  });
});

describe("grading settings", () => {
  it("the exercise list sets the near-miss margin (0–100 % of the target width)", () => {
    const a = { state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: vi.fn(() => true) };
    const root = document.createElement("div");
    exercisesPage(root, a);
    const near = root.querySelector<HTMLInputElement>("[data-near]")!;
    expect(near.value).toBe(String(Math.round(a.state.settings.nearMissMargin * 100)));
    near.value = "30";
    near.dispatchEvent(new Event("change"));
    expect(a.state.settings.nearMissMargin).toBeCloseTo(0.3);
    expect(a.save).toHaveBeenCalledTimes(1);
    near.value = "150";
    near.dispatchEvent(new Event("change"));
    expect(a.state.settings.nearMissMargin).toBeCloseTo(0.3);
  });
});

describe("leaving a measuring page", () => {
  it("free play gives the measuring input back", async () => {
    const { engine } = await import("../../shared/measure/engine");
    const close = vi.spyOn(engine, "close");
    const root = document.createElement("div");
    const leave = freePage(root, { state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
    leave?.();
    expect(close).toHaveBeenCalled();
    close.mockRestore();
  });
});

describe("back links", () => {
  it("the list, free play and progress name where they lead: the Vibrato Coach, not \"Start\"", async () => {
    const { progressPage } = await import("./ui/progress");
    const app = () => ({ state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
    for (const page of [exercisesPage, freePage, progressPage]) {
      const root = document.createElement("div");
      const leave = page(root, app());
      const back = root.querySelector("a.back")!;
      expect([back.getAttribute("href"), back.textContent!.trim()]).toEqual(["#/vibrato", "Inlay Vibrato Coach"]);
      leave?.();
    }
  });
});

describe("the exercise list", () => {
  it("between the number and the title each card draws its exercise: the passing example as a small line over the target pitch", () => {
    const root = document.createElement("div");
    exercisesPage(root, { state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
    const cards = [...root.querySelectorAll<HTMLAnchorElement>("a.tool")];
    expect(cards).toHaveLength(ORDER.length);
    for (const card of cards) {
      const kids = [...card.children].map((e) => e.tagName.toLowerCase() + (e.classList.length ? "." + e.classList[0] : ""));
      expect(kids.slice(0, 3)).toEqual(["span.step", "svg.ex-glyph", "h3"]);
      const svg = card.querySelector("svg.ex-glyph")!;
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      const d = svg.querySelector("path")!.getAttribute("d")!;
      const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
      expect(nums.length).toBeGreaterThan(40);
      expect(nums.every(Number.isFinite)).toBe(true);
      expect(svg.querySelector("line.ex-glyph-zero")).not.toBeNull();
    }
    // a bend climbs far above the target pitch; a plain vibrato stays near it
    const glyphTop = (id: string) => {
      const card = cards[ORDER.indexOf(id)];
      const ys = card.querySelector("path")!.getAttribute("d")!.match(/[ML][\d.]+ ([\d.]+)/g)!.map((m) => Number(m.split(" ")[1]));
      return Number(card.querySelector("line")!.getAttribute("y1")) - Math.min(...ys);
    };
    const bendId = ORDER.find((id) => EXERCISES[id].segments.some((g) => g.items.some((i) => i.bend)))!;
    expect(glyphTop(bendId)).toBeGreaterThan(glyphTop(ORDER[0]));
  });
});

describe("the exercise bar", () => {
  it("every control has its title above it, like the metronome's fields", () => {
    const root = document.createElement("div");
    const leave = exercisePage(root, { state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true }, ORDER[0]);
    const title = (sel: string) => root.querySelector(sel)!.closest(".field")?.firstElementChild?.textContent?.trim();
    expect(title("[data-bpm]")).toBe("Tempo");
    expect(title("[data-sub]")).toBe("Klick");
    expect(title("[data-rule]")).toBe("Zählen");
    leave?.();
  });
});

describe("unverified starting values", () => {
  it("the * is explained right under the goal line, on the exercise page and on the start page, not only on hover", async () => {
    const app = () => ({ state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
    const { homePage } = await import("./ui/home");
    for (const mount of [(r: HTMLElement) => exercisePage(r, app(), ORDER[0]), (r: HTMLElement) => homePage(r, app())]) {
      const root = document.createElement("div");
      const leave = mount(root);
      expect(root.querySelector(".unv"), "the goal line has an unverified value").not.toBeNull();
      const foot = root.querySelector("[data-unv-foot]");
      expect(foot?.textContent).toContain("ungeprüft: Startwert");
      expect(foot?.closest("details")).toBeNull();
      leave?.();
    }
  });
});

describe("not calibrated links to #/gitarre", () => {
  const app = () => ({ state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
  it("on an exercise page and in free play without a noise floor", () => {
    for (const [page, arg] of [[exercisePage, ORDER[0]], [freePage, undefined]] as const) {
      const root = document.createElement("div");
      const leave = page(root, app(), arg);
      expect(root.querySelector('[data-input] a[href="#/gitarre"]'), String(arg)).not.toBeNull(); // in the input row
      leave?.();
    }
  });
  it("calibrated: no such link", () => {
    for (const [page, arg] of [[exercisePage, ORDER[0]], [freePage, undefined]] as const) {
      const a = app();
      a.shared.settings.calibration.floorRms = 0.001;
      const root = document.createElement("div");
      const leave = page(root, a, arg);
      expect(root.querySelector('[data-input] a[href="#/gitarre"]'), String(arg)).toBeNull();
      leave?.();
    }
  });
});
