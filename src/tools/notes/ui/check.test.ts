// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { GUITAR_6_STD } from "../../../shared/instrument";
import { CAP_DAYS } from "../core/memory";
import type { Attempt } from "../core/stats";
import { type AppState, defaultState } from "../core/store";
import { notesApp } from "../core/testutil";
import { cardPopupHtml, whenText } from "./heat";
import { sessionPage } from "./session";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const E = "gtr6-std:pos2name:0:0";
const A = "gtr6-std:pos2name:1:0";
const START = [0, 12].flatMap((fret) => [0, 1, 2, 3, 4, 5].map((s) => `gtr6-std:pos2name:${s}:${fret}`));
/** Answered well after 3, 14 and 30 days: still well known when the 30 days are over. */
const stable = (last: number) => [last + 47 * DAY, last + 44 * DAY, last + 30 * DAY, last];

const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
/** Right answers of 1 s (or `over`), given this long ago. */
function answered(st: AppState, id: string, agos: number[], over: Partial<Attempt> = {}) {
  const attempts = agos.map((ago) => ({ ts: Date.now() - ago, ms: 1000, correct: true, ...over }));
  st.cards[id] = { attempts, total: attempts.length, wrong: 0, firstSeen: attempts[0].ts };
}

let cleanup: (() => void) | void;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function mount(setup: (s: AppState) => void = () => {}) {
  const state = defaultState();
  state.settings.cardTypes = ["pos2name"];
  setup(state);
  const app = notesApp(state, { save: vi.fn(() => true) });
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  cleanup = sessionPage("check")(root, app);
  const text = (sel: string) => root.querySelector(sel)!.textContent!;
  return {
    root, app, stage: () => text("[data-say]"), run: () => text("[data-run]"), stats: () => text("[data-stats]"),
    count: (id: string) => state.cards[id]?.attempts.length ?? 0,
    /** Cards on the piles: to do, again, done (the asked one lies on none). */
    piles: () => {
      const n = (id: string) => Number(text(`[data-pile="${id}"] .ct-count`));
      return [n("open"), n("again"), n("today") + n("week") + n("later")];
    },
  };
}
const oneDue = (s: AppState) => {
  answered(s, E, [40 * DAY]);
  answered(s, A, [60_000]);
};
const twoDue = (s: AppState) => {
  answered(s, E, [40 * DAY]);
  answered(s, A, [40 * DAY]);
};

describe("daily check", () => {
  it("says how many are due before the start", () => {
    const { root, stage } = mount(twoDue);
    expect(root.querySelector("h1")!.textContent).toBe("Täglicher Check");
    expect(stage()).toContain("2 Karten fällig");
    expect(stage()).toContain("zum Starten");
    expect(root.querySelector<HTMLElement>("[data-run]")!.hidden).toBe(true);
  });
  it("ends when the due cards are done and says when the next one is", () => {
    const { root, stage, run, stats, count } = mount(oneDue);
    key(" ");
    expect(run()).toContain("Noch 1 von 1");
    key("e");
    expect(run()).toContain("Alle erledigt");
    key(" ");
    expect(stage()).toContain("Geschafft");
    expect(stage()).toMatch(/Nächste Karte in 5 Tagen/);
    expect(stats()).toBe(""); // the last answer is not part of the closing words
    expect(root.querySelector("[data-say] a")!.getAttribute("href")).toBe("#/notes/karten");
    expect(root.querySelector("[data-names]")!.hasAttribute("hidden")).toBe(true);
    key(" "); // nothing left: Space asks nothing more
    key("a");
    expect([count(E), count(A)]).toEqual([2, 1]);
    expect(stage()).toContain("Nächste Karte");
  });
  it("shows what is done, what comes again and what is still open", () => {
    const { run, piles, stats, stage } = mount(twoDue);
    expect(piles()).toEqual([2, 0, 0]);
    key(" ");
    expect(run()).toContain("Noch 2 von 2");
    expect(piles()).toEqual([1, 0, 0]);
    key("c"); // wrong
    expect(stats()).toContain("kommt gleich noch einmal");
    expect(run()).toContain("Noch 2 von 2");
    expect(run()).toContain("1 kommt noch einmal");
    key(" ");
    expect(piles()).toEqual([0, 1, 0]);
    key("c");
    expect(run()).toContain("2 kommen noch einmal");
    for (let i = 0; i < 2; i++) {
      key(" ");
      key("e"); // right for one of them
    }
    expect(run()).toContain("Noch 1 von 2");
    key(" ");
    expect(piles()).toEqual([0, 0, 1]);
    expect(stage()).not.toContain("Geschafft");
  });
  it("a missed card does not come straight back while another one is open", () => {
    const { count } = mount(twoDue);
    key(" ");
    key("c");
    key(" ");
    key("c");
    expect([count(E), count(A)]).toEqual([2, 2]);
  });
  it("a missed card comes until it is known, and the end says so", () => {
    const { stage, stats, count } = mount(oneDue);
    key(" ");
    key("c");
    key(" ");
    key("e");
    expect(count(E)).toBe(3);
    expect(stats()).not.toContain("Erinnerung war"); // only the first answer says something about the days before
    key(" ");
    expect(stage()).toContain("Geschafft");
    expect(stage()).toContain("1 davon brauchte mehr als einen Anlauf");
  });
  it("right but too slow is said to be too slow and comes again", () => {
    const { stats, run } = mount(oneDue);
    key(" ");
    const now = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(now + 7000);
    key("e");
    expect(stats()).toContain("zu langsam · kommt gleich noch einmal");
    expect(run()).toContain("1 kommt noch einmal");
  });
  it("an answer over 60 s changes nothing", () => {
    const { run, stats, count } = mount(oneDue);
    key(" ");
    const now = performance.now();
    vi.spyOn(performance, "now").mockReturnValue(now + 61_000);
    key("e");
    expect(count(E)).toBe(1);
    expect(stats()).toContain("zu lange, nicht gewertet");
    expect(stats()).not.toContain("Erinnerung war");
    expect(run()).toContain("Noch 1 von 1");
  });
  it("says how well it was remembered and when it returns", () => {
    const { root, stats } = mount(oneDue);
    key(" ");
    key("e");
    expect(stats()).toMatch(/Erinnerung war 80 % · wieder in \d+ Tagen/);
    expect(stats()).not.toContain("aufgefrischt");
    expect(root.querySelector("[data-eval] .outlook")!.textContent).toMatch(/In diesem Check.*E \(Saite 6, Bund 0\).*wieder in/s);
  });
  it("says when a card came because of the 30 days", () => {
    const { stats } = mount((s) => answered(s, E, stable(31 * DAY)));
    key(" ");
    key("e");
    expect(stats()).toMatch(/Erinnerung war 9\d %/);
    expect(stats()).toContain(`nach ${CAP_DAYS} Tagen aufgefrischt`);
  });
  it("Esc leaves early: what is left stays due", () => {
    const { stage } = mount(twoDue);
    key(" ");
    key("c");
    key("Escape");
    expect(stage()).toMatch(/Karten? fällig/);
    expect(stage()).not.toContain("Geschafft");
  });
  it("unlocks nothing", () => {
    const { app, stage } = mount((s) => START.forEach((id) => answered(s, id, [42 * DAY, 41 * DAY, 40 * DAY])));
    key(" ");
    for (let i = 0; i < 200 && !stage().includes("Geschafft"); i++) {
      key("eadgb"[(i + Math.floor(i / 5)) % 5]); // shifted, or it keeps step with the repeat gap
      key(" ");
    }
    expect(stage()).toContain("Geschafft");
    expect(app.state.unlocked["gtr6-std"].pos2name).toHaveLength(12);
  });
  it("points to Karten when nothing was answered yet", () => {
    const { root, stage } = mount();
    expect(stage()).toContain("Fang mit „Karten“ an");
    expect(root.querySelector("[data-say] a")!.getAttribute("href")).toBe("#/notes/karten");
  });
  it("with nothing due it says when the next card is, and Space starts nothing", () => {
    const { root, stage } = mount((s) => answered(s, E, [60_000]));
    expect(stage()).toContain("Nichts fällig");
    expect(stage()).toContain("Nächste Karte in 5 Tagen");
    key(" ");
    expect(stage()).toContain("Nichts fällig");
    expect(root.querySelector("[data-names]")!.hasAttribute("hidden")).toBe(true);
  });
  it("another card type starts a new list", () => {
    const { root, run, stage } = mount((s) => {
      twoDue(s);
      answered(s, "gtr6-std:name2pos:0:4", [40 * DAY]);
    });
    const tick = (v: string, on: boolean) => {
      const box = root.querySelector<HTMLInputElement>(`[data-types] input[value="${v}"]`)!;
      box.checked = on;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    };
    key(" ");
    tick("name2pos", true);
    expect(run()).toContain("Noch 3 von 3");
    tick("pos2name", false);
    expect(run()).toContain("Noch 1 von 1");
    tick("zone", true);
    tick("name2pos", false); // zones were never answered: nothing to ask
    expect(stage()).toContain("Fang mit „Karten“ an");
    tick("pos2name", true); // back again, before any key
    expect(stage()).toContain("2 Karten fällig");
  });
  it("counts anew when the tab is looked at again, and while it stays open", () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    const { stage } = mount((s) => {
      answered(s, E, stable(29.5 * DAY));
      answered(s, A, stable(28.5 * DAY));
    });
    expect(stage()).toContain("Nächste Karte in 12 Stunden");
    vi.setSystemTime(Date.now() + DAY);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(stage()).toContain("1 Karte fällig");
    vi.setSystemTime(Date.now() + DAY);
    vi.advanceTimersByTime(60_000);
    expect(stage()).toContain("2 Karten fällig");
  });
});

describe("recall in the popup", () => {
  it("shows recall and return for answered, unlocked cards only", () => {
    const st = defaultState();
    answered(st, E, [DAY]);
    answered(st, A, [40 * DAY]);
    answered(st, "gtr6-std:pos2name:0:1", [DAY]); // locked
    const html = (string: number, fret: number) => cardPopupHtml(GUITAR_6_STD, "pos2name", { string, fret }, st);
    expect(html(0, 0)).toMatch(/Erinnerung 94 % · wieder in \d+ Tagen/);
    expect(html(1, 0)).toMatch(/Erinnerung 80 % · jetzt fällig/);
    expect(html(0, 1)).not.toContain("Erinnerung");
  });
  it("says when in minutes, hours or days", () => {
    expect([1, 60_001, HOUR - 1, HOUR, 3 * HOUR, DAY, 14 * DAY].map(whenText)).toEqual([
      "in 1 Minute", "in 2 Minuten", "in 1 Stunde", "in 1 Stunde", "in 3 Stunden", "in 1 Tag", "in 14 Tagen",
    ]);
  });
});
