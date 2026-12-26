// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { GUITAR_6_STD, NATURAL_PCS } from "../../../shared/instrument";
import { checkCards } from "../core/check";
import { ALL_PCS } from "../core/filter";
import { type AppState, defaultState } from "../core/store";
import { notesApp } from "../core/testutil";
import { sessionPage } from "./session";

const F = "gtr6-std:pos2name:0:1"; // F on the low E string: locked at the start
const G = "gtr6-std:pos2name:0:3";
const START = [0, 12].flatMap((f) => [0, 1, 2, 3, 4, 5].map((s) => `gtr6-std:pos2name:${s}:${f}`));
const EVERY = [0, 1, 2, 3, 4, 5];
const seat = (st: AppState, id: string) =>
  void (st.cards[id] = { attempts: [1, 2, 3].map((ts) => ({ ts, ms: 500, correct: true })), total: 3, wrong: 0, firstSeen: 1 });
const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

let cleanup: (() => void) | void;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

/** Free practice, Bild → Name, on the low E string with the given notes. */
function mount(pcs: number[], patch: (s: AppState) => void = () => {}) {
  const state = defaultState();
  state.settings.cardTypes = ["pos2name"];
  state.settings.filter = { pcs, strings: [0] };
  patch(state);
  const app = notesApp(state, { save: vi.fn(() => true) });
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  // a microphone that never answers: enough to look at the page with guitar chosen
  cleanup = sessionPage("free", { openInput: () => new Promise(() => {}), listInputs: async () => [], raf: () => 0, caf: () => {} })(root, app);
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  return { root, app, $, click: (sel: string) => $(sel).click(), count: (id: string) => state.cards[id]?.attempts.length ?? 0 };
}

describe("free practice", () => {
  it("asks a locked card and stores the answer, but unlocks nothing and stays out of the check", () => {
    // every free card sits: in Karten the next answer would unlock one
    const { app, count } = mount([5], (s) => START.forEach((id) => seat(s, id)));
    const before = structuredClone(app.state.unlocked);
    key(" ");
    key("f");
    expect(count(F)).toBe(1);
    expect(app.state.unlocked).toEqual(before);
    expect(checkCards(GUITAR_6_STD, app.state).map((c) => c.card.id)).not.toContain(F);
  });
  it("a single card is asked again and again", () => {
    const { count } = mount([5]);
    for (let i = 0; i < 3; i++) {
      key(" ");
      key("f");
    }
    expect(count(F)).toBe(3);
  });
  it("shows at most eight weakest cards and the board without locks; no unlock outlook, no pile of locked cards", () => {
    const { root, $ } = mount(ALL_PCS, (s) => {
      s.settings.filter.strings = EVERY;
      START.forEach((id) => seat(s, id));
    });
    expect($("[data-eval]").hidden).toBe(true); // nothing to show before the first answer
    key(" ");
    key("c");
    expect(root.querySelectorAll("[data-eval] .outlook li")).toHaveLength(8);
    expect(root.querySelector(".stand-dir")).toBeNull();
    expect(root.querySelectorAll("[data-eval-board] .mark.heat")).toHaveLength(78);
    expect(root.querySelector("[data-eval-board] .mark.locked")).toBeNull();
    expect(root.querySelector('[data-pile="stock"]')).toBeNull();
  });
  it("lists only answered cards: the other 77 would fill it with dashes and never change", () => {
    const { root } = mount(ALL_PCS, (s) => (s.settings.filter.strings = EVERY));
    key(" ");
    key("c");
    expect(root.querySelectorAll("[data-eval] .outlook li")).toHaveLength(1);
  });
  it("paused while asking: the list does not name the asked card, and goes when nothing is left on it", () => {
    const two = mount([5, 7], (s) => [F, G].forEach((id) => seat(s, id)));
    const rows = (root: HTMLElement) => root.querySelectorAll("[data-eval] .outlook li").length;
    key(" ");
    key("c");
    expect(rows(two.root)).toBe(2);
    key(" ");
    key("p");
    expect(rows(two.root)).toBe(1);
    cleanup?.();
    const one = mount([5]);
    key(" ");
    key("f");
    key(" ");
    key("p");
    expect(one.root.querySelector("[data-eval] .outlook")).toBeNull();
  });
});

describe("a pause while a card is asked", () => {
  it("no row names the asked note, not even its card in the other direction", () => {
    const { root } = mount([5], (s) => {
      s.settings.cardTypes = ["pos2name", "name2pos"];
      [F, "gtr6-std:name2pos:0:5"].forEach((id) => seat(s, id));
    });
    key(" ");
    if (root.querySelector("[data-board] .mark.target")) key("f");
    else root.querySelectorAll("[data-board] rect.hit")[1].dispatchEvent(new Event("mousedown"));
    expect(root.querySelectorAll("[data-eval] .outlook li")).toHaveLength(2);
    key(" ");
    key("p");
    expect(root.querySelector("[data-eval]")!.textContent).not.toContain("F (Saite 6");
  });
});

describe("the filter box", () => {
  const pressed = (root: HTMLElement, sel: string) => [...root.querySelectorAll(`${sel}[aria-pressed="true"]`)].map((b) => b.textContent);
  it("shows the choice and how many cards fit; only this mode has it", () => {
    const { root, $ } = mount(NATURAL_PCS, (s) => {
      s.settings.cardTypes = ["pos2name", "name2pos"];
      s.settings.filter.strings = [0, 1];
    });
    expect($("[data-filter-count]").textContent).toBe("30 Karten");
    expect(pressed(root, "[data-quick]")).toEqual(["Stammtöne"]);
    expect(pressed(root, "[data-string]")).toEqual(["6", "5"]);
    expect($('[data-kind-count="pos2name"]').textContent).toBe(" (16/78)");
    cleanup?.();
    cleanup = sessionPage("learn")(root, notesApp());
    expect(root.querySelector("[data-filter]")).toBeNull();
  });
  it("a quick choice sets the notes, single ones change it, and it is saved", () => {
    const { root, app, click } = mount([5]);
    click('[data-quick="accidentals"]');
    expect(app.state.settings.filter.pcs).toEqual([1, 3, 6, 8, 10]);
    expect(pressed(root, "[data-quick]")).toEqual(["Halbtöne"]);
    click('[data-pc="0"]');
    expect(app.state.settings.filter.pcs).toEqual([0, 1, 3, 6, 8, 10]);
    expect(pressed(root, "[data-quick]")).toEqual([]);
    click("[data-strings-all]");
    expect(app.state.settings.filter.strings).toEqual(EVERY);
    expect(app.save).toHaveBeenCalledTimes(3);
  });
  it("the last note and the last string cannot be switched off", () => {
    const { app, $, click } = mount([5]);
    expect([$<HTMLButtonElement>('[data-pc="5"]').disabled, $<HTMLButtonElement>('[data-string="0"]').disabled]).toEqual([true, true]);
    click('[data-pc="5"]');
    click('[data-string="0"]');
    expect(app.state.settings.filter).toEqual({ pcs: [5], strings: [0] });
  });
  it("a change during a question drops it unanswered and asks from the new choice", () => {
    const { click, count } = mount([5]);
    key(" ");
    click('[data-pc="7"]');
    click('[data-pc="5"]');
    key("g");
    expect([count(F), count(G)]).toEqual([0, 1]);
  });
  it("a card to be repeated after an error does not come back once it is filtered out", () => {
    const { app, click, count } = mount([5, 7]);
    key(" ");
    key("c"); // wrong for both
    const wrong = Object.keys(app.state.cards)[0];
    click(`[data-pc="${wrong === F ? 5 : 7}"]`);
    for (let i = 0; i < 5; i++) {
      key("c");
      key(" ");
    }
    expect(count(wrong)).toBe(1);
  });
  it("a change during a pause: Space asks from the new choice", () => {
    const { click, count } = mount([5]);
    key(" ");
    key("p");
    click('[data-pc="7"]');
    click('[data-pc="5"]');
    key(" ");
    key("g");
    expect([count(F), count(G)]).toEqual([0, 1]);
  });
  it("a change during a pause ends the round: no list of the old choice, and it says when nothing fits", () => {
    const { root, $, click } = mount([5, 7], (s) => {
      s.settings.cardTypes = ["pos2name", "allnote"];
      s.settings.filter.strings = EVERY;
    });
    root.querySelector<HTMLInputElement>('[data-types] input[value="pos2name"]')!.click(); // only Alle Stellen is left
    key(" ");
    key("p");
    expect($("[data-say]").textContent).toContain("Pausiert");
    click('[data-string="5"]');
    expect($("[data-say]").textContent).toContain("Zu dieser Auswahl gibt es keine Karte");
    expect($("[data-eval]").hidden).toBe(true);
  });
  it("Space on a filter button just clicked starts the question instead of clicking it again", () => {
    const { app, $, click, count } = mount([5]);
    click('[data-pc="7"]');
    const space = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    $('[data-pc="7"]').dispatchEvent(space);
    expect(space.defaultPrevented).toBe(true);
    key("c");
    expect(count(F) + count(G)).toBe(1);
    expect(app.state.settings.filter.pcs).toEqual([5, 7]);
  });
  it("nothing fits: the page says what to change, also in the middle of a round", () => {
    const { $, click } = mount(ALL_PCS, (s) => {
      s.settings.cardTypes = ["allnote"];
      s.settings.filter.strings = EVERY;
    });
    key(" ");
    click('[data-string="5"]');
    expect($("[data-filter-count]").textContent).toBe("0 Karten");
    expect($("[data-say]").textContent).toContain("Zu dieser Auswahl gibt es keine Karte");
    click('[data-string="5"]');
    expect($("[data-say]").textContent).toContain("zum Starten");
  });
  it("guitar with only keyboard types chosen: counts what is really asked", () => {
    const { $ } = mount(ALL_PCS, (s) => {
      s.settings.answerInput = "guitar";
      s.settings.filter.strings = EVERY;
    });
    expect($("[data-filter-count]").textContent).toBe("72 Karten"); // the fallback Name → Bild
  });
});
