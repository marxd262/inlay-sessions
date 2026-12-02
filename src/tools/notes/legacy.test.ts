import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { unionMs } from "../../shell/practice";
import { mem } from "../../shell/testing/mem-storage";
import { parseImport } from "../../shell/whole";
import type { Whole } from "../../shell/types";
import type { AppState } from "./core/store";
import { notelearnerLegacy } from "./legacy";
import { notesTool } from "./tool";

const NOW = 1_764_600_000_000;
const OLD_SETTINGS = {
  targetMs: { pos2name: 2500, name2pos: 3000, guitar: 5000 }, cardTypes: ["pos2name", "name2pos"], weakN: 10, instrumentId: "gtr6-std",
  answerInput: "keyboard", lang: "en", naming: "de", theme: "dark", tracker: { auto: false, collapsed: true }, persistAsked: true, sound: true,
  drill: { step: 3, bpm: 60, stringOrder: "original", auto: false, autoCycles: 3, autoSeconds: 30, step1Metronome: false },
  input: { deviceId: null, deviceLabel: null, channel: 1, gateDb: -50 },
};
const PHASES = [
  { start: 1_000_000, end: 1_600_000, tool: "karten" },
  { start: 2_000_000, end: 2_300_000, tool: "drill" },
  { start: 2_200_000, end: 2_500_000, tool: "other" }, // overlaps: union time must stay the same
];

const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))));

/** NoteLearner's database as its IdbStore wrote it (schema version 1). */
async function oldDb(f: IDBFactory) {
  const open = f.open("notelearner", 1);
  open.onupgradeneeded = () => {
    const db = open.result;
    const a = db.createObjectStore("attempts", { keyPath: "id", autoIncrement: true });
    a.createIndex("cardId", "cardId");
    a.createIndex("ts", "ts");
    const p = db.createObjectStore("practice", { keyPath: "id", autoIncrement: true });
    p.createIndex("start", "start");
    p.createIndex("tool", "tool");
    db.createObjectStore("state", { keyPath: "key" });
  };
  const db = await req(open);
  const tx = db.transaction(["attempts", "practice", "state"], "readwrite");
  tx.objectStore("attempts").add({ cardId: "gtr6-std:pos2name:0:0", ts: 1000, ms: 900, correct: true });
  tx.objectStore("attempts").add({ cardId: "gtr6-std:pos2name:0:0", ts: 2000, ms: 4000, correct: false, input: "guitar" });
  tx.objectStore("attempts").add({ cardId: "gtr6-std:name2pos:1:3", ts: 3000, ms: 1500, correct: true });
  for (const ph of PHASES) tx.objectStore("practice").add(ph);
  const st = tx.objectStore("state");
  st.put({ key: "settings", value: OLD_SETTINGS });
  st.put({ key: "unlocked", value: {} });
  st.put({ key: "cardMeta", value: { "gtr6-std:pos2name:0:0": { total: 2, wrong: 1, firstSeen: 1000 } } });
  st.put({ key: "clocks", value: { stopwatch: { acc: 7000, since: null }, timer: { acc: 0, since: null, duration: 600000 }, lastSeen: 5 } });
  st.put({ key: "lastExport", value: 123 });
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
}

/** Everything in the old database, to prove that reading it changed nothing. */
async function dump(f: IDBFactory) {
  const db = await req(f.open("notelearner"));
  const tx = db.transaction(["attempts", "practice", "state"], "readonly");
  const out = await Promise.all(["attempts", "practice", "state"].map((s) => req(tx.objectStore(s).getAll())));
  const version = db.version;
  db.close();
  return { version, out };
}

const OLD_EXPORT = JSON.stringify({
  version: 2, settings: OLD_SETTINGS, unlocked: {}, lastExport: 77,
  cards: { "gtr6-std:pos2name:0:0": { attempts: [[1, 900, 1], [2, 4000, 0, 1]], total: 2, wrong: 1, firstSeen: 1000 } },
  practice: { log: [[1000, 1600, 0], [2000, 2300, 1]], stopwatch: { acc: 0, since: null }, timer: { acc: 0, since: null, duration: 0 }, lastSeen: 0 },
});

describe("taking over NoteLearner's data", () => {
  it("reads the old database: every attempt, settings, practice time under notes.<area>", async () => {
    const f = new IDBFactory();
    await oldDb(f);
    const r = await notelearnerLegacy.read({ idb: f, ls: mem(), now: NOW });
    if (!r || "error" in r) throw new Error("expected data");
    const attempts = Object.values(r.state.cards).flatMap((c) => c.attempts);
    expect(attempts).toHaveLength(3);
    expect(r.state.cards["gtr6-std:pos2name:0:0"]).toMatchObject({ total: 2, wrong: 1 });
    expect(r.state.cards["gtr6-std:pos2name:0:0"].attempts[1]).toEqual({ ts: 2000, ms: 4000, correct: false, input: "guitar" });
    expect(r.state.settings.targetMs.pos2name).toBe(2500);
    expect(r.state.settings.drill.step).toBe(3);
    expect(r.shared.settings).toMatchObject({ lang: "en", naming: "de", theme: "dark", tracker: { auto: false, collapsed: true } });
    expect(r.shared.settings!.input).toEqual({ ...OLD_SETTINGS.input, detector: "pitchy" });
    expect(r.shared.practice!.log.map((i) => i.tool)).toEqual(["notes.karten", "notes.drill", "notes.other"]);
    expect(r.shared.practice!.log.every((i) => i.id === undefined)).toBe(true); // new rows in the new database
    expect(unionMs(r.shared.practice!.log)).toBe(unionMs(PHASES));
    expect(r.shared.practice!.stopwatch).toEqual({ acc: 7000, since: null });
    expect(r.shared.lastExport).toBe(123);
  });

  it("leaves the old database and localStorage exactly as they were", async () => {
    const f = new IDBFactory();
    await oldDb(f);
    const ls = mem({ "notelearner.v1": "{broken", other: "x" });
    const before = await dump(f);
    const keys = () => Object.fromEntries(Array.from({ length: ls.length }, (_, i) => [ls.key(i)!, ls.getItem(ls.key(i)!)]));
    const lsBefore = keys();
    await notelearnerLegacy.read({ idb: f, ls, now: NOW });
    expect(await dump(f)).toEqual(before);
    expect(keys()).toEqual(lsBefore); // in particular no notelearner.v1.corrupt-<ts> backup
  });

  it("without the old database, reads NoteLearner's localStorage save", async () => {
    const ls = mem({ "notelearner.v1": OLD_EXPORT });
    const r = await notelearnerLegacy.read({ idb: new IDBFactory(), ls, now: NOW });
    if (!r || "error" in r) throw new Error("expected data");
    expect(r.state.cards["gtr6-std:pos2name:0:0"].attempts).toHaveLength(2);
    expect(r.shared.practice!.log.map((i) => [i.start, i.tool])).toEqual([[1_000_000, "notes.karten"], [2_000_000, "notes.drill"]]);
  });

  it("works without IndexedDB too", async () => {
    const r = await notelearnerLegacy.read({ ls: mem({ "notelearner.v1": OLD_EXPORT }), now: NOW });
    expect(r && !("error" in r) && r.shared.lastExport).toBe(77);
  });

  it("nothing there: null, and no empty notelearner database gets created", async () => {
    const f = new IDBFactory();
    expect(await notelearnerLegacy.read({ idb: f, ls: mem(), now: NOW })).toBeNull();
    expect((await f.databases()).map((d) => d.name)).not.toContain("notelearner");
  });

  it("an unreadable localStorage save is reported, not taken over", async () => {
    const r = await notelearnerLegacy.read({ ls: mem({ "notelearner.v1": "{broken" }), now: NOW });
    expect(r).toHaveProperty("error");
  });

  it("imports an old NoteLearner export file", () => {
    const r = notelearnerLegacy.fromExport(JSON.parse(OLD_EXPORT));
    expect(r!.state.cards["gtr6-std:pos2name:0:0"].attempts).toHaveLength(2);
    expect(r!.shared.lastExport).toBe(77);
    expect(notelearnerLegacy.fromExport({ version: 1, shared: {}, tools: {} })).toBeNull(); // an Inlay Sessions backup
  });
});

describe("importing an old NoteLearner export on the data page", () => {
  it("a version 1 export becomes Inlay Notes data, never an empty backup", () => {
    const v1 = { version: 1, settings: { weakN: 12 }, unlocked: {}, cards: { x: { attempts: [{ ts: 5000, ms: 900, correct: false }], total: 1, wrong: 1, firstSeen: 5000 } } };
    const w = parseImport(JSON.stringify(v1), [notesTool]) as Whole;
    const notes = w.tools.notes as AppState;
    expect(notes.cards.x.attempts).toEqual([{ ts: 5000, ms: 900, correct: false }]);
    expect(notes.settings.weakN).toBe(12);
  });
});

describe("a browser that refuses IndexedDB", () => {
  const throwing = { open: () => { throw new DOMException("denied", "SecurityError"); } } as unknown as IDBFactory;
  const erroring = {
    open: () => {
      const r = {} as IDBOpenDBRequest & { error: DOMException };
      queueMicrotask(() => { Object.assign(r, { error: new DOMException("blocked", "InvalidStateError") }); r.onerror?.({ preventDefault() {} } as unknown as Event); });
      return r;
    },
  } as unknown as IDBFactory;
  it("still reads NoteLearner's localStorage save", async () => {
    for (const idb of [throwing, erroring]) {
      const r = await notelearnerLegacy.read({ idb, ls: mem({ "notelearner.v1": OLD_EXPORT }), now: NOW });
      expect(r && !("error" in r) && r.shared.lastExport).toBe(77);
    }
  });
});
