// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GUITAR_6_STD } from "../../../shared/instrument";
import { whenText } from "../ui/heat";
import { checkCards, startRun } from "./check";
import { checkPile, learnPile, PILES, returnPile } from "./piles";
import { defaultState } from "./store";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("piles", () => {
  it("what is to do lies left, what is done right", () => {
    expect(PILES).toEqual({
      check: { left: ["open", "again"], right: ["today", "week", "later"] },
      learn: { left: ["stock", "loose"], right: ["solid"] },
      weak: { left: ["loose"], right: ["solid"] },
      free: { left: ["loose"], right: ["solid"] },
    });
    expect([learnPile(true), learnPile(false)]).toEqual(["solid", "loose"]);
  });
  it.each([
    [5 * MIN, "today", "in 5 Minuten"],
    [23 * HOUR + 29 * MIN, "today", "in 23 Stunden"],
    [23 * HOUR + 30 * MIN, "week", "in 1 Tag"],
    [6 * DAY + 11 * HOUR, "week", "in 6 Tagen"],
    [6 * DAY + 12 * HOUR, "later", "in 7 Tagen"],
    [30 * DAY, "later", "in 30 Tagen"],
  ] as const)("the return pile agrees with the text on the card: %d ms", (ms, pile, text) => {
    expect(returnPile(ms)).toBe(pile);
    expect(whenText(ms)).toBe(text);
  });
  it("in the check a card lies by its state, a known one by its return", () => {
    const now = 1_765_000_000_000;
    const st = defaultState();
    const id = "gtr6-std:pos2name:0:0";
    const answer = (ago: number, correct: boolean) => {
      const s = st.cards[id];
      st.cards[id] = { attempts: [...(s?.attempts ?? []), { ts: now - ago, ms: 1000, correct }], total: 1, wrong: 0, firstSeen: 0 };
    };
    answer(40 * DAY, true);
    const [card] = startRun(checkCards(GUITAR_6_STD, st), st, now);
    expect(checkPile(card, st, now)).toBe("open");
    answer(0, false);
    expect(checkPile(card, st, now)).toBe("again");
    answer(0, true);
    expect(checkPile(card, st, now)).toBe("today"); // just missed: back within hours
    st.cards[id].attempts = [st.cards[id].attempts[0], { ts: now, ms: 1000, correct: true }];
    expect(checkPile(card, st, now)).toBe("later");
  });
});
