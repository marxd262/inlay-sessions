import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";
import { ShellDb } from "../../shell/db";
import { defaultWhole } from "../../shell/whole";
import { type StoredAttempt, type VibratoState, vibratoData } from "./data";
import { vibratoTool } from "./tool";

const run = (ts: number, pass = true): StoredAttempt => ({ ts, ex: "wrist_pivot", bpm: 60, pass, issue: pass ? null : "rate", notes: [{ slot: 0, note: "G3", found: true, values: { rateHz: 5.5 }, failed: [] }] });
const open = (f: IDBFactory) => ShellDb.open(f, [vibratoTool]);

describe("Inlay Vibrato Coach data in the shell database", () => {
  it("round-trips settings and runs", async () => {
    const f = new IDBFactory();
    const db = await open(f);
    const w = defaultWhole([vibratoTool]);
    const st = w.tools.vibrato as VibratoState;
    st.settings.inARow.wrist_pivot = false;
    st.settings.nearMissMargin = 0.3;
    st.attempts.push(run(1000), run(2000, false));
    await db.save(w);
    db.close();
    const back = (await (await open(f)).load())!.tools.vibrato as VibratoState;
    expect(back).toEqual(st);
  });

  it("writes only new runs; a second save writes nothing", async () => {
    const db = await open(new IDBFactory());
    const w = defaultWhole([vibratoTool]);
    const st = w.tools.vibrato as VibratoState;
    st.attempts.push(run(1));
    await db.save(w);
    const writer = { add: vi.fn(), put: vi.fn(), delete: vi.fn() };
    expect(vibratoData.idb.write(st, writer)).toBe(false);
    expect(writer.add).not.toHaveBeenCalled();
    st.attempts.push(run(2), run(3));
    await Promise.all([db.save(w), db.save(w)]);
    expect((await db.stats()).stores["vibrato.attempts"]).toBe(3);
  });

  it("normalize keeps valid runs and settings in range, drops the rest", () => {
    const st = vibratoData.normalize({ settings: { inARow: { a: true, b: "x" }, nearMissMargin: 2, tuningTolCents: 10 }, attempts: [run(1), { ts: "x" }, null] }) as VibratoState;
    expect(st.settings).toEqual({ inARow: { a: true }, nearMissMargin: vibratoData.defaults().settings.nearMissMargin, tuningTolCents: 10 });
    expect(st.attempts).toEqual([run(1)]);
    expect(vibratoData.normalize("junk")).toHaveProperty("error");
  });
});
