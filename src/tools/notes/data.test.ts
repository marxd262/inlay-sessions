import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { ShellDb } from "../../shell/db";
import { defaultWhole } from "../../shell/whole";
import { recordAttempt } from "./core/stats";
import { type AppState, defaultState } from "./core/store";
import { notesData } from "./data";
import { notesTool } from "./tool";

const answer = (st: AppState, id: string, ts: number, ms = 900, correct = true) => (st.cards[id] = recordAttempt(st.cards[id], { ts, ms, correct })!);
const open = (f: IDBFactory) => ShellDb.open(f, [notesTool]);

describe("Inlay Notes data in the shell database", () => {
  it("round-trips settings, unlocks and attempts", async () => {
    const f = new IDBFactory();
    const db = await open(f);
    const w = defaultWhole([notesTool]);
    const st = w.tools.notes as AppState;
    st.settings.targetMs.pos2name = 2500;
    answer(st, "gtr6-std:pos2name:0:0", 1000);
    answer(st, "gtr6-std:pos2name:0:0", 2000, 4000, false);
    await db.save(w);
    db.close();
    const back = (await (await open(f)).load())!.tools.notes as AppState;
    expect(back.settings.targetMs.pos2name).toBe(2500);
    expect(back.cards["gtr6-std:pos2name:0:0"]).toMatchObject({ total: 2, wrong: 1, firstSeen: 1000 });
    expect(back.cards["gtr6-std:pos2name:0:0"].attempts).toEqual([{ ts: 1000, ms: 900, correct: true }, { ts: 2000, ms: 4000, correct: false }]);
    expect(back.unlocked).toEqual(st.unlocked);
  });

  it("writes only new attempts, and overlapping saves never write one twice", async () => {
    const db = await open(new IDBFactory());
    const w = defaultWhole([notesTool]);
    const st = w.tools.notes as AppState;
    answer(st, "c1", 1);
    await db.save(w);
    answer(st, "c1", 2);
    answer(st, "c2", 3);
    await Promise.all([db.save(w), db.save(w), db.save(w)]);
    expect((await db.stats()).stores["notes.attempts"]).toBe(3);
  });

  it("a correction of the last attempt replaces its row instead of adding one", async () => {
    const f = new IDBFactory();
    const db = await open(f);
    const w = defaultWhole([notesTool]);
    const st = w.tools.notes as AppState;
    answer(st, "c1", 1000, 900, false);
    await db.save(w);
    const c = st.cards.c1;
    st.cards.c1 = { ...c, attempts: [...c.attempts.slice(0, -1), { ...c.attempts.at(-1)!, correct: true, corrected: true }] };
    await db.save(w);
    expect((await db.stats()).stores["notes.attempts"]).toBe(1);
    db.close();
    const back = (await (await open(f)).load())!.tools.notes as AppState;
    expect(back.cards.c1.attempts).toEqual([{ ts: 1000, ms: 900, correct: true, corrected: true }]);
  });

  it("normalize repairs bad fields and refuses what is no Notes state", () => {
    const st = defaultState();
    const raw = JSON.parse(JSON.stringify(notesData.serialize(st)));
    raw.settings.weakN = 99999;
    raw.settings.drill.bpm = "fast";
    const fixed = notesData.normalize(raw) as AppState;
    expect(fixed.settings.weakN).toBe(1000);
    expect(fixed.settings.drill.bpm).toBe(st.settings.drill.bpm);
    expect(notesData.normalize({ nope: 1 })).toHaveProperty("error");
  });

  it("serialize then normalize keeps every attempt, flags included", () => {
    const st = defaultState();
    answer(st, "c1", 1000);
    st.cards.c1.attempts[0] = { ...st.cards.c1.attempts[0], input: "guitar" };
    expect(notesData.normalize(JSON.parse(JSON.stringify(notesData.serialize(st))))).toEqual(st);
  });

  it("the Notes state has no shared fields any more", () => {
    const st = defaultState() as unknown as Record<string, unknown> & { settings: Record<string, unknown> };
    expect(st.practice).toBeUndefined();
    expect(st.lastExport).toBeUndefined();
    for (const k of ["lang", "theme", "naming", "tracker", "persistAsked", "input"]) expect(st.settings[k]).toBeUndefined();
  });
});

// moved from guitar-data.test.ts (NoteLearner's IdbStore), now through the shell database
describe("guitar attempts in the shell database", () => {
  it("writes the guitar fields and updates a corrected last attempt without a duplicate", async () => {
    const f = new IDBFactory();
    const db = await open(f);
    const w = defaultWhole([notesTool]);
    const st = w.tools.notes as AppState;
    st.cards["c"] = { attempts: [{ ts: 1000, ms: 2000, correct: false, input: "guitar" }], total: 1, wrong: 1, firstSeen: 1000 };
    await db.save(w);
    st.cards["c"] = { ...st.cards["c"], attempts: [{ ts: 1000, ms: 2000, correct: true, input: "guitar", corrected: true }], wrong: 0 };
    await db.save(w);
    let back = (await db.load())!;
    let notes = back.tools.notes as AppState;
    expect(notes.cards["c"].attempts).toEqual([{ ts: 1000, ms: 2000, correct: true, input: "guitar", corrected: true }]);
    expect(notes.cards["c"].wrong).toBe(0);
    // after a load the store must still know which row to update
    notes.cards["c"].attempts[0] = { ...notes.cards["c"].attempts[0], correct: false };
    await db.save(back);
    back = (await db.load())!;
    notes = back.tools.notes as AppState;
    expect(notes.cards["c"].attempts).toHaveLength(1);
    expect(notes.cards["c"].attempts[0].correct).toBe(false);
  });

  it("a correction made while a save is running is written by the next save", async () => {
    const db = await open(new IDBFactory());
    const w = defaultWhole([notesTool]);
    const st = w.tools.notes as AppState;
    st.cards["c"] = { attempts: [{ ts: 1000, ms: 2000, correct: true }], total: 1, wrong: 0, firstSeen: 1000 };
    await db.save(w);
    st.cards["c"] = { ...st.cards["c"], attempts: [...st.cards["c"].attempts, { ts: 5000, ms: 2500, correct: false, input: "guitar" }] };
    const running = db.save(w); // the new attempt is being written …
    for (let i = 0; i < 3; i++) await Promise.resolve(); // write() has read the state, its transaction is open
    st.cards["c"] = { ...st.cards["c"], attempts: [st.cards["c"].attempts[0], { ts: 5000, ms: 2500, correct: true, input: "guitar", corrected: true }] };
    await running; // … and corrected before that write finished
    await db.save(w);
    const back = (await db.load())!.tools.notes as AppState;
    expect(back.cards["c"].attempts.at(-1)).toEqual({ ts: 5000, ms: 2500, correct: true, input: "guitar", corrected: true });
  });
});

describe("lifting the guitar input setting", () => {
  it("Notes hands a stored input setting to the shell (data from before it was shared)", () => {
    const input = { deviceId: "x", deviceLabel: "Helix", channel: 2, gateDb: -40 };
    expect(notesTool.liftShared!({ settings: { input } })).toEqual({ input });
    expect(notesTool.liftShared!({ settings: {} })).toEqual({});
    expect(notesTool.liftShared!(null)).toEqual({});
  });
});

