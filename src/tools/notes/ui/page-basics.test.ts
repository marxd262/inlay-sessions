// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultState, type AppState } from "../core/store";
import { createDrillPage } from "./drill";
import { homePage } from "./home";
import { showNotice } from "../../../shell/notice";
import { sessionPage } from "./session";
import { notesApp } from "../core/testutil";

const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
let cleanup: (() => void) | void;
afterEach(() => {
  cleanup?.();
  cleanup = undefined;
  vi.useRealTimers();
  delete document.documentElement.dataset.theme;
});

describe("drill without audio", () => {
  it("says so instead of doing nothing", () => {
    const state = defaultState();
    state.settings.drill.step = 2;
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    cleanup = createDrillPage(() => { throw new Error("NotAllowedError"); })(root, notesApp(state, { save: vi.fn(() => true) }));
    key(" ");
    expect(root.querySelector("[data-status]")!.textContent).toContain("Kein Ton");
    key(" "); // still not running, no crash
    expect(root.querySelector("[data-status]")!.textContent).toContain("Kein Ton");
  });
});

describe("unknown is not zero", () => {
  it("cards never answered show – instead of 0,00 and ?", () => {
    const state = defaultState();
    state.settings.cardTypes = ["pos2name"];
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    cleanup = sessionPage("learn")(root, notesApp(state, { save: vi.fn(() => true) }));
    key(" ");
    key("c");
    const evalText = root.querySelector("[data-eval]")!.textContent!;
    expect(evalText).not.toContain("0,00");
    expect(evalText).not.toMatch(/·\s*\?/);
  });
});


describe("headings", () => {
  it("session evaluation uses h2 under the page h1", () => {
    const state = defaultState();
    state.settings.cardTypes = ["pos2name"];
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    cleanup = sessionPage("learn")(root, notesApp(state, { save: vi.fn(() => true) }));
    key(" ");
    key("c");
    expect(root.querySelector("[data-eval] h2")).not.toBeNull();
    // an h3 only below its direction's h2: no level is skipped
    for (const h3 of root.querySelectorAll("[data-eval] h3")) expect(h3.closest(".stand-dir")?.querySelector("h2")).not.toBeNull();
  });
  it("home has exactly one h1", () => {
    const root = document.createElement("div");
    cleanup = homePage(root, notesApp(defaultState(), { save: vi.fn(() => true) }));
    expect(root.querySelectorAll("h1")).toHaveLength(1);
  });
});

describe("icons instead of characters", () => {
  it("mode cards, picker and result line use svg icons", () => {
    const root = document.createElement("div");
    cleanup = homePage(root, notesApp(defaultState(), { save: vi.fn(() => true) }));
    expect(root.querySelector(".tool-go svg")).not.toBeNull();
    expect(root.querySelector(".tool-go")!.textContent).not.toContain("→");
    cleanup?.();
    const state = defaultState();
    state.settings.cardTypes = ["pos2name"];
    const s = document.createElement("div");
    document.body.replaceChildren(s);
    cleanup = sessionPage("learn")(s, notesApp(state, { save: vi.fn(() => true) }));
    expect(s.querySelector(".multi-btn svg")).not.toBeNull();
    expect(s.querySelector(".multi-btn")!.textContent).not.toContain("▾");
    key(" ");
    key("c");
    expect(s.querySelector("[data-stats] svg")).not.toBeNull();
    expect(s.querySelector("[data-stats]")!.textContent).not.toMatch(/[✓✗]/);
  });
});

describe("notice", () => {
  it("shows a short status message and hides it again", () => {
    vi.useFakeTimers();
    showNotice("Stand aus einem anderen Tab übernommen");
    const n = document.querySelector<HTMLElement>("[data-notice]")!;
    expect(n.textContent).toContain("anderen Tab");
    expect(n.hidden).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(n.hidden).toBe(true);
  });
});
