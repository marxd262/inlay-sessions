// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { defaultShared } from "../../shell/whole";
import { defaultState, type Run, type TimingState } from "./data";
import { timingTool } from "./tool";

const NOW = Date.now();
const run = (ex: Run["ex"], pass: boolean | null, o: Partial<Run> = {}): Run => ({ ts: NOW - 60_000, ex, bpm: 80, input: "mouse", offs: [], ref: { mean: -12, sd: 9 }, ownRef: false, pass, ...o });
const state = (runs: Run[]): TimingState => ({ ...defaultState(), runs });

afterEach(() => timingTool.setLocale!("de", "en"));

describe("Inlay Timing Coach", () => {
  it("summary names the first step not passed", () => {
    expect(timingTool.summary!(state([]), defaultShared())).toBe("Weiter: P1 Zwei Takte Klick, ein Takt Pause");
    expect(timingTool.summary!(state([run("p1", true), run("p1", true), run("p1", true)]), defaultShared())).toBe("Weiter: P2 Zwei Takte Klick, zwei Takte Pause");
    const all = (["p1", "p2", "p3", "p4", "p5"] as const).flatMap((id) => [run(id, true), run(id, true), run(id, true)]);
    expect(timingTool.summary!(state(all), defaultShared())).toBe("Alle Stufen bestanden");
  });

  it("areas by route", () => {
    expect(timingTool.area("grundbeat")).toBe("grundbeat");
    expect(timingTool.area("uebung")).toBe("pausen");
    expect(timingTool.area("")).toBe("other");
  });

  it("home: today's reference per input, progress, and the tempo of the last pass", () => {
    const root = document.createElement("div");
    const st = state([run("grund", null), run("p1", true, { bpm: 70 }), run("p1", true), run("p1", true, { bpm: 90 }), run("p2", true)]);
    let viewed = false;
    timingTool.routes[""](root, { state: st, shared: defaultShared(), save: () => true, practiceView: () => void (viewed = true) } as never);
    const lead = root.querySelector(".tool-lead")!.textContent!;
    expect(lead).toContain("Maus");
    expect(lead).toContain("12 ms früh ±9 ms");
    expect(lead).toContain("Gitarre");
    expect(lead).toContain("Heute noch nicht gemessen");
    const items = [...root.querySelectorAll(".tools.list .tool")].map((a) => a.textContent!);
    expect(items).toHaveLength(5);
    expect(items[0]).toContain("bestanden bei 90 BPM");
    expect(items[1]).toContain("1 von 3 in Folge");
    expect(items[2]).toContain("2 Takte Klick · 4 Takte Pause · ×3");
    expect(root.querySelector('a[href="#/timing/uebung/p3"]')).not.toBeNull();
    expect(root.querySelector('a[href="#/timing/grundbeat"]')).not.toBeNull();
    expect(viewed).toBe(true);
  });

  it("a Grundbeat of yesterday is not today's reference", () => {
    const root = document.createElement("div");
    timingTool.routes[""](root, { state: state([run("grund", null, { ts: NOW - 2 * 86400_000 })]), shared: defaultShared(), save: () => true } as never);
    expect(root.querySelector(".tool-lead")!.textContent).not.toContain("12 ms");
  });
});
