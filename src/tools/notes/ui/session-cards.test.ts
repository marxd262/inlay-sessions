// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GUITAR_6_STD, pitchClass } from "../../../shared/instrument";
import { unlockOrder } from "../core/cards";
import { type AppState, type CardMotion, defaultState } from "../core/store";
import type { Attempt } from "../core/stats";
import { fakeMotion, notesApp } from "../core/testutil";
import { sessionPage } from "./session";

const inst = GUITAR_6_STD;
const DAY = 86_400_000;
const E = "gtr6-std:pos2name:0:0";
const A = "gtr6-std:pos2name:1:0";
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const order = unlockOrder(inst);
const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

let motion: ReturnType<typeof fakeMotion>;
let clock = 0;
let cleanup: (() => void) | void;
beforeEach(() => {
  clock = 0;
  motion = fakeMotion();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  motion.restore();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function answered(st: AppState, id: string, agos: number[], over: Partial<Attempt> = {}) {
  const attempts = agos.map((ago) => ({ ts: Date.now() - ago * DAY, ms: 1500, correct: true, ...over }));
  st.cards[id] = { attempts, total: attempts.length, wrong: 0, firstSeen: attempts[0].ts };
}
function mount(mode: "learn" | "weak" | "check", setup: (s: AppState) => void = () => {}, speed: CardMotion = "calm") {
  const state = defaultState();
  state.settings.cardTypes = ["pos2name"];
  const app = notesApp(state, { save: vi.fn(() => true) });
  state.settings.cardMotion = speed;
  setup(state);
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  cleanup = sessionPage(mode)(root, app);
  const $ = (sel: string) => root.querySelector<HTMLElement>(sel)!;
  return {
    root, app, $,
    stage: () => $("[data-stage] .ct-center").textContent!,
    say: () => $("[data-say]").textContent!,
    front: () => $(".ct-center .front"),
    count: (id: string) => Number($(`[data-pile="${id}"] .ct-count`).textContent),
    last: (id: string) => state.cards[id].attempts.at(-1)!,
  };
}
type M = ReturnType<typeof mount>;
/** Answers a name → position card by a click on its string, at the right or a wrong fret. */
function place(m: M, right: boolean) {
  const s = 6 - Number(/Saite (\d)/.exec(m.$(".ct-center .sub").textContent!)![1]);
  const note = m.$(".ct-center .big").textContent!;
  const pc = NAMES.includes(note) ? NAMES.indexOf(note) : (NAMES.indexOf(note[0]) + 11) % 12;
  const f = [...Array(13).keys()].find((x) => (pitchClass(inst, s, x) === pc) === right)!;
  m.root.querySelectorAll("[data-board] rect.hit")[s * 13 + f].dispatchEvent(new Event("mousedown"));
}
const lowE = (s: AppState) => {
  s.settings.cardTypes = ["name2pos"];
  s.unlocked[inst.id].name2pos = [order.findIndex((p) => p.string === 0 && p.fret === 5)]; // one card: A on string 6
};
const ONLY = "gtr6-std:name2pos:0:9";

describe("cards: the clock", () => {
  it("name → position: it starts when the card is readable", () => {
    const m = mount("learn", lowE);
    key(" ");
    clock = 1000;
    place(m, true);
    expect(m.last(ONLY).ms).toBeCloseTo(853);
  });
  it.each(["off", "fast", "normal", "calm"] as const)("position → name: it starts at once, the question is on the neck (%s)", (speed) => {
    const m = mount("check", (s) => answered(s, E, [40]), speed);
    key(" ");
    clock = 1000;
    key("e");
    expect(m.last(E).ms).toBe(1000);
  });
  it("an answer during the move ends it and is timed from its start", () => {
    const m = mount("learn", lowE);
    key(" ");
    clock = 50;
    place(m, true);
    expect(motion.cards()[0].done).toBe(true);
    expect(m.last(ONLY).ms).toBe(50);
    expect(m.$("[data-stats]").textContent).not.toContain("∞");
  });
});

describe("cards: where they go", () => {
  it("check: a missed card goes to Noch einmal, a known one to its return pile", async () => {
    const m = mount("check", (s) => {
      answered(s, E, [78, 75, 61, 31]);
      answered(s, A, [78, 75, 61, 31]);
    });
    expect(m.count("open")).toBe(2);
    key(" ");
    clock = 1000;
    key("c"); // wrong for both
    expect(m.front().classList.contains("bad")).toBe(true);
    expect(m.$(".card-note").textContent).toBe("noch einmal");
    key(" ");
    await motion.finishAll();
    expect([m.count("open"), m.count("again")]).toEqual([0, 1]);
    for (let i = 0; i < 12 && !m.say().includes("Geschafft"); i++) {
      clock += 1000;
      key(i % 3 ? "a" : "e");
      key(" ");
    }
    await motion.finishAll();
    expect(m.say()).toContain("Geschafft");
    expect([m.count("open"), m.count("again"), m.count("today") + m.count("week") + m.count("later")]).toEqual([0, 0, 2]);
  });
  it("check: right but too slow is red and says so, the result line keeps its tick", () => {
    const m = mount("check", (s) => answered(s, E, [40]));
    key(" ");
    clock = 7000;
    key("e");
    expect(m.front().classList.contains("bad")).toBe(true);
    expect(m.$(".card-note").textContent).toBe("zu langsam");
    expect(m.$("[data-stats] .result-icon").classList.contains("ok")).toBe(true);
  });
  it("check: a known card says when it returns", () => {
    const m = mount("check", (s) => answered(s, E, [78, 75, 61, 31]));
    key(" ");
    clock = 1000;
    key("e");
    expect(m.front().classList.contains("ok")).toBe(true);
    expect(m.$(".card-note").textContent).toBe("in 30 Tagen");
  });
  it("Karten: a card that sits goes to Sitzt; an unlock deals one from Gesperrt", async () => {
    const m = mount("learn", (s) => {
      lowE(s);
      answered(s, ONLY, [2, 1]); // one good answer more and it sits
    });
    expect([m.count("loose"), m.count("solid")]).toEqual([1, 0]);
    const locked = m.count("stock");
    key(" ");
    clock = 1000;
    place(m, true);
    expect(m.$(".card-note").textContent).toBe("sitzt");
    expect(m.root.querySelectorAll(".ct-fly")).toHaveLength(1); // the unlocked one
    expect(m.count("stock")).toBe(locked - 1);
    key(" ");
    await motion.finishAll();
    expect(m.count("solid")).toBe(1);
  });
  it("Karten: the colour is the answer, the line is the pile", () => {
    const sure = mount("learn", (s) => {
      lowE(s);
      answered(s, ONLY, [5, 4, 3, 2, 1], { ms: 900 });
    });
    key(" ");
    clock = 1000;
    place(sure, false);
    expect(sure.front().classList.contains("bad")).toBe(true);
    expect(sure.$(".card-note").textContent).toBe("sitzt");
    cleanup?.();
    clock = 0;
    const fresh = mount("learn", lowE);
    key(" ");
    clock = 1000;
    place(fresh, true);
    expect(fresh.front().classList.contains("ok")).toBe(true);
    expect(fresh.$(".card-note").textContent).toBe("noch nicht");
  });
  it("Schwachstellen: no Gesperrt, and the piles hold the weakest cards there are now", async () => {
    const m = mount("weak", (s) => (s.settings.weakN = 5));
    expect(m.root.querySelector('[data-pile="stock"]')).toBeNull();
    expect(m.count("loose") + m.count("solid")).toBe(5);
    for (let i = 0; i < 6; i++) {
      key(" ");
      clock += 1000;
      key("e");
    }
    key("Escape");
    await motion.finishAll();
    expect(m.count("loose") + m.count("solid")).toBe(5);
  });
  it("an answer over 60 s has no colour and goes back where it came from", async () => {
    const m = mount("check", (s) => answered(s, E, [40]));
    key(" ");
    clock = 61_000;
    key("e");
    expect(m.front().className).not.toMatch(/\b(ok|bad)\b/);
    expect(m.$(".card-note").textContent).toBe("nicht gewertet");
    key(" ");
    expect(m.count("open")).toBe(0); // the same one again, on the table
    key("Escape");
    await motion.finishAll();
    expect(m.count("open")).toBe(1);
  });
  it("the last card of the check, missed again and again: no count goes wrong", async () => {
    const m = mount("check", (s) => answered(s, E, [40]));
    for (let i = 0; i < 3; i++) {
      key(" ");
      clock += 1000;
      key("c");
      expect([m.count("open"), m.count("again")]).toEqual([0, 0]);
    }
    key(" ");
    clock += 1000;
    key("e");
    key(" ");
    expect(m.say()).toContain("Geschafft");
    await motion.finishAll();
    expect(m.count("open") + m.count("again")).toBe(0);
  });
  it("a lower target counts the piles anew without a move", () => {
    const m = mount("learn", (s) => {
      lowE(s);
      s.unlocked[inst.id].name2pos = [0, 1];
      for (const id of ["gtr6-std:name2pos:0:4", "gtr6-std:name2pos:1:9"]) answered(s, id, [3, 2, 1], { ms: 2500 });
    });
    expect([m.count("loose"), m.count("solid")]).toEqual([0, 2]);
    const el = m.root.querySelector<HTMLInputElement>("[data-target='name2pos']")!;
    el.value = "2";
    el.dispatchEvent(new Event("change", { bubbles: true }));
    expect([m.count("loose"), m.count("solid")]).toEqual([2, 0]);
    expect(motion.moves).toHaveLength(0);
  });
});

/** Ticks or unticks a card type. */
function tick(m: M, v: string, on: boolean) {
  const box = m.root.querySelector<HTMLInputElement>(`[data-types] input[value="${v}"]`)!;
  box.checked = on;
  box.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("cards: after the review", () => {
  it("another choice before the start counts the piles anew, in Karten and in Schwachstellen", () => {
    const m = mount("learn", (s) => (s.settings.cardTypes = ["pos2name", "name2pos"]));
    expect([m.count("stock"), m.count("loose")]).toEqual([132, 18]);
    tick(m, "name2pos", false);
    expect([m.count("stock"), m.count("loose")]).toEqual([66, 12]);
    tick(m, "zone", true);
    tick(m, "pos2name", false); // no zone is free yet
    expect(m.count("loose")).toBe(0);
    expect(m.say()).toContain("noch nichts frei");
    cleanup?.();
    const w = mount("weak");
    const n = w.root.querySelector<HTMLInputElement>("[data-weakn]")!;
    n.value = "5";
    n.dispatchEvent(new Event("change", { bubbles: true }));
    expect(w.count("loose")).toBe(5);
  });
  it("a choice with nothing free ends the question: no names, no answer to a card that is gone", () => {
    const m = mount("learn");
    key(" ");
    tick(m, "zone", true);
    tick(m, "pos2name", false);
    expect(m.say()).toContain("noch nichts frei");
    expect(m.$("[data-names]").hidden).toBe(true);
    key("e");
    expect(Object.values(m.app.state.cards).flatMap((c) => c.attempts)).toHaveLength(0);
  });
  it("the clock does not jump back when the card becomes readable", () => {
    const times = [50, 146, 147, 150, 300, 1000].map((at) => {
      clock = 0;
      const m = mount("learn", lowE);
      key(" ");
      clock = at;
      place(m, true);
      cleanup?.();
      return Math.round(m.last(ONLY).ms);
    });
    expect(times).toEqual([50, 146, 147, 147, 153, 853]);
  });
  it("Space after the end keeps the closing words and the piles", async () => {
    const m = mount("check", (s) => answered(s, E, [78, 75, 61, 31]));
    key(" ");
    clock = 1000;
    key("e");
    key(" ");
    await motion.finishAll();
    key(" ");
    expect(m.say()).toContain("Geschafft");
    expect(m.count("later")).toBe(1);
  });
  it("check: an answered card that is not in the new list goes without a flight", () => {
    const m = mount("check", (s) => {
      answered(s, E, [40]);
      answered(s, "gtr6-std:name2pos:1:9", [40]);
    });
    key(" ");
    clock = 1000;
    key("e");
    tick(m, "name2pos", true);
    expect(m.root.querySelector(".ct-fly")).toBeNull();
    expect(m.stage()).toContain("Saite 5");
  });
  it("a type change in a paused check takes the covered card away", () => {
    const m = mount("check", (s) => {
      answered(s, E, [40]);
      answered(s, "gtr6-std:name2pos:1:9", [40]);
    });
    key(" ");
    key("p");
    tick(m, "name2pos", true);
    expect(m.$(".ct-center").innerHTML).toBe("");
    key(" ");
    expect(m.stage()).not.toBe("");
  });
  it("pulses for right, shakes for wrong, does nothing for an answer that does not count", () => {
    const reaction = (at: number, k: string) => {
      clock = 0;
      mount("check", (s) => answered(s, E, [40]));
      key(" ");
      clock = at;
      const n = motion.moves.length;
      key(k);
      const frames = JSON.stringify(motion.moves.slice(n).map((m) => m.frames));
      cleanup?.();
      return frames.includes("scale(1.04)") ? "pulse" : frames.includes("translateX") ? "shake" : "none";
    };
    expect([reaction(1000, "e"), reaction(1000, "c"), reaction(7000, "e"), reaction(61_000, "e")]).toEqual(["pulse", "shake", "shake", "none"]);
  });
});

describe("cards: pause, leaving, switching", () => {
  it("pause covers the question, resume turns it back and starts the clock anew", () => {
    const m = mount("learn", lowE);
    key(" ");
    clock = 1000;
    key("p");
    expect(m.stage()).toBe("");
    expect(m.say()).toContain("Pausiert");
    clock = 9000;
    key(" ");
    expect(m.stage()).toContain("Saite 6");
    expect(m.say()).toBe("");
    clock = 10_000;
    place(m, true);
    expect(m.last(ONLY).ms).toBeCloseTo(853);
  });
  it("pause after an answer files the card", async () => {
    const m = mount("check", (s) => {
      answered(s, E, [40]);
      answered(s, A, [40]);
    });
    key(" ");
    key("c");
    key("p");
    expect(m.$(".ct-center").innerHTML).toBe("");
    expect(m.root.querySelectorAll(".ct-fly")).toHaveLength(1); // filed, not just gone
    await motion.finishAll();
    expect([m.count("open"), m.count("again")]).toEqual([1, 1]);
  });
  it("P and Esc during the move", async () => {
    const m = mount("learn", lowE);
    key(" ");
    key("p");
    key(" ");
    key("Escape");
    expect(m.$(".ct-center").innerHTML).toBe("");
    expect(m.say()).toContain("zum Starten");
    await motion.finishAll();
    expect(document.querySelector(".ct-fly")).toBeNull();
    expect(m.count("loose")).toBe(1);
  });
  it("another card type mid-question: the open card goes without a flight, a new one is drawn", () => {
    const m = mount("check", (s) => {
      answered(s, E, [40]);
      answered(s, "gtr6-std:name2pos:1:9", [40]);
    });
    key(" ");
    tick(m, "name2pos", true);
    tick(m, "pos2name", false); // the old card is not in the new list any more
    expect(document.querySelector(".ct-fly")).toBeNull();
    expect(m.stage()).toContain("Saite 5");
    expect(m.count("open")).toBe(0);
  });
  it("leaving the page during a move", async () => {
    mount("check", (s) => {
      answered(s, E, [40]);
      answered(s, A, [40]);
    });
    key(" ");
    key("c");
    key(" ");
    cleanup?.();
    cleanup = undefined;
    expect(document.querySelector(".ct-fly")).toBeNull();
    await motion.finishAll();
  });
});

describe("cards: the rest", () => {
  it("the accidental typed so far shows on the card, without a new move", () => {
    const m = mount("learn");
    key(" ");
    const n = motion.moves.length;
    key("-");
    expect(m.$(".ct-center .big").textContent).toBe("♭ _");
    expect(motion.moves).toHaveLength(n);
  });
  it("auto-next waits its time, then moves", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const m = mount("learn", (s) => (s.settings.autoNextBy.keyboard = { on: true, okMs: 800, badMs: 800 }));
    key(" ");
    key("e");
    vi.advanceTimersByTime(790);
    expect(m.root.querySelector(".ct-fly")).toBeNull();
    vi.advanceTimersByTime(20);
    expect(m.root.querySelector(".ct-fly")).not.toBeNull();
    expect(m.stage()).toContain("?");
  });
  it("the speed is a switch, kept, and used from the next card on; an answer key stays an answer", () => {
    const m = mount("learn");
    key(" ");
    const btn = m.root.querySelector<HTMLButtonElement>('[data-motion="off"]')!;
    expect(m.root.querySelector('[data-motion="calm"]')!.getAttribute("aria-pressed")).toBe("true");
    btn.focus();
    btn.click();
    expect(m.app.state.settings.cardMotion).toBe("off");
    expect(m.app.save).toHaveBeenCalled();
    expect(btn.getAttribute("aria-pressed")).toBe("true");
    const n = motion.moves.length;
    btn.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(Object.values(m.app.state.cards).flatMap((c) => c.attempts)).toHaveLength(1);
    key(" ");
    expect(motion.moves).toHaveLength(n);
  });
  it("an unchanged text under the neck is not redrawn: its button keeps the focus", () => {
    const m = mount("check", (s) => answered(s, E, [0.1]));
    const a = m.root.querySelector<HTMLElement>("[data-say] a")!;
    document.dispatchEvent(new Event("visibilitychange"));
    expect(m.root.querySelector("[data-say] a")).toBe(a);
  });
});
