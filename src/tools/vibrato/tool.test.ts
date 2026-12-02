// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { defaultShared } from "../../shell/whole";
import type { StoredAttempt, VibratoState } from "./data";
import { EXERCISES } from "./exercises/config";
import { vibratoTool } from "./tool";
import { ORDER } from "./ui/exercises";
import { exercisePage } from "./ui/exercises";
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

describe("not calibrated links to #/gitarre", () => {
  const app = () => ({ state: vibratoTool.data.defaults() as VibratoState, shared: defaultShared(), save: () => true });
  it("on an exercise page and in free play without a noise floor", () => {
    for (const [page, arg] of [[exercisePage, ORDER[0]], [freePage, undefined]] as const) {
      const root = document.createElement("div");
      const leave = page(root, app(), arg);
      expect(root.querySelector('a[href="#/gitarre"]'), String(arg)).not.toBeNull();
      leave?.();
    }
  });
});
