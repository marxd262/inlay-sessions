import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ShellDb } from "../../shell/db";
import type { Tool } from "../../shell/types";
import { defaultWhole } from "../../shell/whole";
import { defaultState, type Run, type TimingState, timingData } from "./data";

const tool = { id: "timing", data: timingData } as unknown as Tool;
const open = (f: IDBFactory) => ShellDb.open(f, [tool]);
const run = (ts: number, pass: boolean | null = true): Run => ({ ts, ex: pass === null ? "grund" : "p3", bpm: 80, input: "mouse", offs: [-12.3, null, 4], ref: { mean: -12, sd: 9 }, ownRef: false, pass });

describe("Inlay Timing Coach data", () => {
  it("defaults: the mouse, 80 BPM, no runs", () => {
    expect(defaultState()).toEqual({ settings: { input: "mouse", bpm: 80, inARow: {} }, runs: [] });
  });

  it("round-trips settings and runs through the shell database", async () => {
    const f = new IDBFactory();
    const db = await open(f);
    const w = defaultWhole([tool]);
    const st = w.tools.timing as TimingState;
    st.settings = { input: "guitar", bpm: 96, inARow: { p3: false } };
    st.runs.push(run(1000), run(2000, null));
    await db.save(w);
    db.close();
    expect((await (await open(f)).load())!.tools.timing).toEqual(st);
  });

  it("the adapter writes only new runs", async () => {
    const db = await open(new IDBFactory());
    const w = defaultWhole([tool]);
    const st = w.tools.timing as TimingState;
    st.runs.push(run(1));
    await db.save(w);
    const writer = { add: vi.fn(), put: vi.fn(), delete: vi.fn() };
    expect(timingData.idb.write(st, writer)).toBe(false);
    st.runs.push(run(2), run(3));
    await db.save(w);
    expect((await db.stats()).stores["timing.runs"]).toBe(3);
  });

  it("normalize keeps good runs field by field, rounds offsets to 0.1 ms", () => {
    const st = timingData.normalize({ settings: {}, runs: [{ ...run(1), offs: [-12.345, null, 3.04] }] }) as TimingState;
    expect(st.runs[0].offs).toEqual([-12.3, null, 3]);
  });

  it("normalize drops broken runs and repairs settings", () => {
    const st = timingData.normalize({
      settings: { input: "nose", bpm: 300, inARow: { p1: true, p2: "x" } },
      runs: [run(1), { ...run(2), ts: "x" }, { ...run(3), ex: "p9" }, { ...run(4), offs: "x" }, { ...run(5), offs: [1, "x"] }, { ...run(6), input: "nose" }, { ...run(7), ref: { mean: "x" } }, { ...run(8), ex: "constructor" }, { ...run(9), ex: "toString" }, null],
    }) as TimingState;
    expect(st.settings).toEqual({ input: "mouse", bpm: 80, inARow: { p1: true } });
    expect(st.runs.map((r) => r.ts)).toEqual([1, 5, 7]);
    expect(st.runs[1].offs).toEqual([1, null]);
    expect(st.runs[2].ref).toBeNull();
    expect(timingData.normalize("junk")).toHaveProperty("error");
  });
});
