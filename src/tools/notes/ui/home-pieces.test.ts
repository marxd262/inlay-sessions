// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { type AppState, defaultState } from "../core/store";
import { homePage } from "./home";
import { notesApp } from "../core/testutil";

describe("mode cards show a piece of the product", () => {
  it("cards strip, drill steps, weakest notes and today's time, all as equal pieces", () => {
    const st = defaultState();
    st.settings.drill.step = 3;
    st.cards["gtr6-std:pos2name:1:0"] = { attempts: [{ ts: 0, ms: 9000, correct: false }], total: 1, wrong: 1, firstSeen: 0 };
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    homePage(root, notesApp(st, { save: vi.fn(() => true) }));
    const pieces = root.querySelectorAll(".tool .tool-piece");
    expect(pieces).toHaveLength(6);
    const strip = root.querySelector(".mode-karten .piece-strip")!;
    expect(strip.querySelectorAll("span")).toHaveLength(78);
    expect(strip.getAttribute("aria-label")).toContain("frei");
    const steps = [...root.querySelectorAll(".mode-drill .piece-steps span")];
    expect(steps.map((s) => s.textContent)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(steps[2].classList.contains("on")).toBe(true);
    const chips = [...root.querySelectorAll(".mode-weak .piece-chips .chip")].map((c) => c.textContent);
    expect(chips.length).toBeGreaterThan(0);
    expect(chips.length).toBeLessThanOrEqual(4);
    expect(chips[0]).toBe("A · 5"); // the only card with a (slow, wrong) attempt
    expect(root.querySelector(".mode-fortschritt .tool-piece")!.textContent).toContain("geübt");
    expect(root.querySelector(".tool-meta")).toBeNull();
  });
  it("the free practice's tile counts the chosen cards, locked ones too", () => {
    const piece = (patch: (s: AppState) => void = () => {}) => {
      const st = defaultState();
      patch(st);
      const root = document.createElement("div");
      homePage(root, notesApp(st));
      return root.querySelector(".mode-auswahl .tool-piece")!.textContent;
    };
    expect(piece()).toBe("150 Karten gewählt");
    expect(piece((s) => {
      s.settings.cardTypes = ["pos2name"];
      s.settings.filter = { pcs: [5], strings: [0] };
    })).toBe("1 Karte gewählt");
    expect(piece((s) => (s.settings.answerInput = "guitar"))).toBe("72 Karten gewählt");
  });
  it("the check tile says how many cards are due", () => {
    const root = document.createElement("div");
    const piece = () => root.querySelector(".mode-check .tool-piece")!.textContent;
    const st = defaultState();
    homePage(root, notesApp(st));
    expect(piece()).toBe("Nichts fällig");
    st.cards["gtr6-std:pos2name:1:0"] = { attempts: [{ ts: Date.now() - 40 * 86_400_000, ms: 1000, correct: true }], total: 1, wrong: 0, firstSeen: 0 };
    st.cards["gtr6-std:pos2name:2:0"] = { attempts: [{ ts: Date.now(), ms: 1000, correct: true }], total: 1, wrong: 0, firstSeen: 0 }; // not due
    homePage(root, notesApp(st));
    expect(piece()).toBe("1 fällig");
    expect(root.querySelector(".mode-check .piece-due")!.classList.contains("on")).toBe(true);
  });
  it("with nothing due the check tile says when the next card is", () => {
    const st = defaultState();
    st.cards["gtr6-std:pos2name:1:0"] = { attempts: [{ ts: Date.now(), ms: 1000, correct: true }], total: 1, wrong: 0, firstSeen: 0 };
    const root = document.createElement("div");
    homePage(root, notesApp(st));
    expect(root.querySelector(".mode-check .tool-piece")!.textContent).toBe("Nichts fällig · nächste in 5 Tagen");
    expect(root.querySelector(".mode-check .piece-due")!.classList.contains("on")).toBe(false);
  });
  it("the check tile counts anew when a tab left open is looked at again", () => {
    const st = defaultState();
    const now = Date.now();
    st.cards["gtr6-std:pos2name:1:0"] = { attempts: [{ ts: now, ms: 1000, correct: true }], total: 1, wrong: 0, firstSeen: 0 };
    const root = document.createElement("div");
    const leave = homePage(root, notesApp(st)) as () => void;
    const piece = () => root.querySelector(".mode-check .tool-piece")!.textContent;
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 10 * 86_400_000);
    expect(piece()).toContain("Nichts fällig");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(piece()).toBe("1 fällig");
    leave();
    clock.mockReturnValue(now);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(piece()).toBe("1 fällig"); // listener gone with the page
    clock.mockRestore();
  });
  it("the check tile counts what the page asks: with guitar only played cards", () => {
    const st = defaultState();
    st.settings.answerInput = "guitar";
    st.settings.cardTypes = ["pos2name"];
    st.cards["gtr6-std:name2pos:0:4"] = { attempts: [{ ts: Date.now() - 40 * 86_400_000, ms: 1000, correct: true }], total: 1, wrong: 0, firstSeen: 0 };
    const root = document.createElement("div");
    homePage(root, notesApp(st));
    expect(root.querySelector(".mode-check .tool-piece")!.textContent).toBe("1 fällig");
  });
  it("weak chips count text→name cards", () => {
    const st = defaultState();
    st.settings.cardTypes = ["text2name"];
    st.cards["gtr6-std:text2name:1:0"] = { attempts: [{ ts: 0, ms: 9000, correct: false }], total: 1, wrong: 1, firstSeen: 0 };
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    homePage(root, notesApp(st, { save: vi.fn(() => true) }));
    const chips = [...root.querySelectorAll(".mode-weak .piece-chips .chip")].map((c) => c.textContent);
    expect(chips[0]).toBe("A · 5");
  });
  it("weak chips show 0–12 for Alle Stellen", () => {
    const st = defaultState();
    st.settings.cardTypes = ["allnote"];
    st.unlocked["gtr6-std"].name2pos = [...Array(78).keys()];
    st.cards["gtr6-std:allnote:9"] = { attempts: [{ ts: 0, ms: 90000, correct: false }], total: 1, wrong: 1, firstSeen: 0 };
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    homePage(root, notesApp(st, { save: vi.fn(() => true) }));
    expect([...root.querySelectorAll(".mode-weak .piece-chips .chip")].map((c) => c.textContent)[0]).toBe("A · 0–12");
  });
  it("weak spot chips never repeat: fret 0/12 and both directions of one note share a chip", () => {
    const root = document.createElement("div");
    homePage(root, notesApp(defaultState(), { save: vi.fn(() => true) })); // fresh: open E is free as 0, 12 and name → position
    const chips = [...root.querySelectorAll(".mode-weak .piece-chips .chip")].map((c) => c.textContent);
    expect(chips.length).toBeGreaterThan(1);
    expect(new Set(chips).size).toBe(chips.length);
  });
});
