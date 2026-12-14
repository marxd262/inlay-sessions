import { describe, expect, it } from "vitest";
import { GUITAR_6_STD } from "../../../shared/instrument";
import { buildCards, isArea } from "./cards";
import { checkCards, dueCards, nextDue, runState, startRun } from "./check";
import type { Attempt } from "./stats";
import { type AppState, askedKinds, defaultState } from "./store";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = 1_765_000_000_000;
const inst = GUITAR_6_STD;
const id = (rest: string) => `${inst.id}:${rest}`;

/** Right answers of 1 s (or `ms`), given this long before NOW. */
function answered(st: AppState, rest: string, agos: number[], over: Partial<Attempt> = {}) {
  const attempts = agos.map((ago) => ({ ts: NOW - ago, ms: 1000, correct: true, ...over }));
  st.cards[id(rest)] = { attempts, total: attempts.length, wrong: 0, firstSeen: attempts[0].ts };
}
const state = (patch: (s: AppState) => void = () => {}) => {
  const st = defaultState();
  st.settings.cardTypes = ["pos2name"];
  patch(st);
  return st;
};
const ids = (list: { card: { id: string } }[]) => list.map((c) => c.card.id);

describe("daily check: which cards", () => {
  it("skips cards never answered, locked cards and kinds not chosen", () => {
    const st = state((s) => {
      answered(s, "pos2name:0:0", [DAY]);
      answered(s, "pos2name:0:1", [DAY]); // locked at the start
      answered(s, "name2pos:0:4", [DAY]); // not chosen
      s.cards[id("pos2name:1:0")] = { attempts: [], total: 0, wrong: 0, firstSeen: 0 };
    });
    expect(ids(checkCards(inst, st))).toEqual([id("pos2name:0:0")]);
  });
  it("a card answered 31 days ago is due, one answered just now is not; the soonest due comes first", () => {
    const st = state((s) => {
      answered(s, "pos2name:0:0", [1000]);
      answered(s, "pos2name:1:0", [31 * DAY]);
    });
    const list = checkCards(inst, st);
    expect(ids(list)).toEqual([id("pos2name:1:0"), id("pos2name:0:0")]);
    expect(ids(dueCards(list, NOW))).toEqual([id("pos2name:1:0")]);
    expect(nextDue(list, NOW)!.card.id).toBe(id("pos2name:0:0"));
    expect(nextDue(dueCards(list, NOW), NOW)).toBeUndefined();
  });
  it("guitar counts only played kinds", () => {
    const st = state((s) => {
      s.settings.answerInput = "guitar";
      answered(s, "name2pos:0:4", [40 * DAY]);
    });
    expect(ids(checkCards(inst, st))).toEqual([id("name2pos:0:4")]);
  });
  it("a zone is graded by its own target", () => {
    const zone = buildCards(inst).filter(isArea).find((c) => c.dir === "zone" && c.positions.length > 2)!;
    const st = state((s) => {
      s.settings.cardTypes = ["pos2name", "zone"];
      s.unlocked[inst.id].name2pos = [...Array(78).keys()];
      answered(s, "pos2name:0:0", [DAY], { ms: 3000 });
      answered(s, zone.id.slice(inst.id.length + 1), [DAY], { ms: 3000 * zone.positions.length });
    });
    const list = checkCards(inst, st);
    expect(list).toHaveLength(2);
    expect(list[0].dueAt).toBe(list[1].dueAt);
  });
  it("guitar asks only what can be played", () => {
    expect(askedKinds({ answerInput: "guitar", cardTypes: ["pos2name", "text2name"] })).toEqual(["name2pos"]);
    expect(askedKinds({ answerInput: "guitar", cardTypes: ["pos2name", "zone"] })).toEqual(["zone"]);
    expect(askedKinds({ answerInput: "keyboard", cardTypes: ["pos2name", "text2name"] })).toEqual(["pos2name", "text2name"]);
  });
});

describe("daily check: one run", () => {
  const E = id("pos2name:0:0");
  const give = (st: AppState, ms: number, correct = true) => {
    const s = st.cards[E];
    st.cards[E] = { ...s, attempts: [...s.attempts, { ts: NOW, ms, correct }] };
  };
  it("holds the cards due at its start, whatever becomes due later", () => {
    const st = state((s) => {
      answered(s, "pos2name:0:0", [40 * DAY]);
      answered(s, "pos2name:1:0", [HOUR]);
    });
    expect(ids(startRun(checkCards(inst, st), st, NOW))).toEqual([E]);
  });
  it("a card is open, missed until it is known, then done; too slow counts as missed", () => {
    const st = state((s) => answered(s, "pos2name:0:0", [40 * DAY]));
    const [card] = startRun(checkCards(inst, st), st, NOW);
    expect(runState(card, st)).toEqual({ state: "open", lapsed: false });
    give(st, 1000, false);
    expect(runState(card, st)).toEqual({ state: "missed", lapsed: true });
    give(st, 7000);
    expect(runState(card, st)).toEqual({ state: "missed", lapsed: true });
    give(st, 4000); // over the target, but known
    expect(runState(card, st)).toEqual({ state: "known", lapsed: true });
  });
});
