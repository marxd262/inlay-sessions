// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultState } from "../core/store";
import { homePage } from "./home";
import { sessionPage } from "./session";
import { notesApp } from "../core/testutil";

const key = (k: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
let cleanup: (() => void) | void;
afterEach(() => {
  cleanup?.();
  vi.useRealTimers();
});

function mount(mode: "learn" | "weak", save: () => boolean = () => true) {
  const state = defaultState();
  state.settings.cardTypes = ["pos2name"];
  const app = notesApp(state, { save: vi.fn(save) });
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  cleanup = sessionPage(mode)(root, app);
  return { root, app };
}
const attempts = (app: { state: ReturnType<typeof defaultState> }) =>
  Object.values(app.state.cards).reduce((n, c) => n + c.attempts.length, 0);
const target = (root: HTMLElement) => {
  const m = root.querySelector("[data-board] circle.mark.target");
  return m ? `${m.getAttribute("cx")},${m.getAttribute("cy")}` : null;
};

describe("confirm phase", () => {
  it("waits for Space, shows Weiter button and evaluation", () => {
    vi.useFakeTimers();
    const { root, app } = mount("learn");
    key(" ");
    key("c");
    vi.advanceTimersByTime(5000);
    expect(attempts(app)).toBe(1);
    expect(root.querySelector<HTMLElement>("[data-next]")!.hidden).toBe(false);
    const ev = root.querySelector<HTMLElement>("[data-eval]")!;
    expect(ev.hidden).toBe(false);
    expect(ev.textContent).toContain("frei");
    expect(ev.textContent).toContain("Nächste Karte:");
    expect(ev.textContent).toMatch(/voraussichtlich in ca\. \d+ Antworten|noch nicht absehbar/); // "c" may be wrong: only wrong answers are not foreseeable
    expect(ev.querySelector(".stand-dir")).not.toBeNull();
    expect(ev.querySelector("svg.fretboard text.mark-tag")).not.toBeNull();
    root.querySelector<HTMLButtonElement>("[data-next]")!.click();
    expect(target(root)).not.toBeNull();
    expect(root.querySelector<HTMLElement>("[data-eval]")!.hidden).toBe(true);
  });
  it("ignores fretboard clicks while waiting", () => {
    const { root, app } = mount("learn");
    key(" ");
    key("c");
    root.querySelector("[data-board] rect.hit")!.dispatchEvent(new Event("mousedown"));
    expect(root.querySelector<HTMLElement>("[data-next]")!.hidden).toBe(false);
    expect(attempts(app)).toBe(1);
  });
  it("Esc ends the session while waiting", () => {
    const { root } = mount("learn");
    key(" ");
    key("c");
    key("Escape");
    expect(root.textContent).toContain("Space zum Starten");
  });
  it("Auto-Weiter continues after 800 ms", () => {
    vi.useFakeTimers();
    const { root, app } = mount("learn");
    const cb = root.querySelector<HTMLInputElement>("[data-autonext]")!;
    cb.checked = true;
    cb.dispatchEvent(new Event("change", { bubbles: true }));
    expect(app.state.settings.autoNextBy.keyboard.on).toBe(true);
    key(" ");
    key("c");
    expect(root.querySelector<HTMLElement>("[data-next]")!.hidden).toBe(false);
    vi.advanceTimersByTime(1600);
    expect(root.querySelector<HTMLElement>("[data-next]")!.hidden).toBe(true);
  });
  it("weak mode shows the weak list instead of the unlock outlook", () => {
    const { root } = mount("weak");
    key(" ");
    key("c");
    const ev = root.querySelector<HTMLElement>("[data-eval]")!;
    expect(ev.querySelector(".stand-dir")).toBeNull();
    expect(ev.querySelector("[data-stand-board]")).toBeNull();
    expect(ev.textContent).toContain("Schwächste");
  });
  it("Karten shows the stand before the start, hides it while asking and shows it again after Esc", () => {
    const { root } = mount("learn");
    const ev = () => root.querySelector<HTMLElement>("[data-eval]")!;
    expect(ev().hidden).toBe(false);
    expect(ev().querySelector(".stand-dir")).not.toBeNull();
    key(" ");
    expect(ev().hidden).toBe(true);
    key("Escape");
    expect(ev().hidden).toBe(false);
    expect(ev().querySelector(".stand-dir")).not.toBeNull();
  });
  it("weak mode shows nothing below the board before the start", () => {
    const { root } = mount("weak");
    expect(root.querySelector<HTMLElement>("[data-eval]")!.hidden).toBe(true);
  });
  it("one active direction: one block, and no switch with nothing to switch to", () => {
    const { root } = mount("learn");
    key(" ");
    key("c");
    expect(root.querySelectorAll("[data-eval] .stand-dir")).toHaveLength(1);
    expect(root.querySelectorAll("[data-eval] [data-stand-board]")).toHaveLength(0);
  });
  it("paused while asking: the asked card's note is hidden", () => {
    const { root } = mount("learn");
    key(" ");
    key("c");
    const tags = () => [...root.querySelectorAll("[data-eval] svg.fretboard text.mark-tag")].map((t) => t.textContent);
    expect(tags()).not.toContain("?"); // answered: nothing to hide
    key(" "); // the next card is asked
    key("p");
    expect(root.querySelector<HTMLElement>("[data-eval]")!.hidden).toBe(false);
    // a "?" on the asked card's place alone would point at the answer of a question for a place: hide every note
    expect(tags().length).toBeGreaterThan(0);
    expect(tags().every((x) => x === "?")).toBe(true);
    for (const n of root.querySelectorAll("[data-eval] .stand-note")) expect(n.textContent).toBe("?");
  });
  it("hovering a row emphasises its place on the board", () => {
    const { root } = mount("learn");
    key(" ");
    key("c");
    expect(root.querySelector("[data-eval] svg.fretboard circle.mark.hot")).toBeNull();
    const li = root.querySelector<HTMLElement>("[data-eval] .stand-rows li[data-card]")!;
    li.dispatchEvent(new Event("pointerover", { bubbles: true }));
    expect(root.querySelector("[data-eval] svg.fretboard circle.mark.hot")).not.toBeNull();
  });
  it("keeps running when saving fails", () => {
    const { app } = mount("learn", () => false);
    key(" ");
    key("c");
    key(" ");
    key("d");
    expect(attempts(app)).toBe(2);
  });
});
