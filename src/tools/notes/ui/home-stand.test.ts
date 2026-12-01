// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { defaultState } from "../core/store";
import { homePage } from "./home";
import { notesApp } from "../core/testutil";

const mount = () => {
  const root = document.createElement("div");
  homePage(root, notesApp(defaultState(), { save: vi.fn(() => true) }));
  return root;
};
const tabs = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>("[data-stand] [role=tab]")];

describe("home stand: one board, a switch per direction", () => {
  it("shows one fretboard and a tab per direction with its unlocked count", () => {
    const root = mount();
    expect(root.querySelectorAll("[data-stand] svg.fretboard")).toHaveLength(1);
    const [a, b] = tabs(root);
    expect(a.textContent).toContain("Bild → Name");
    expect(a.textContent).toContain("78");
    expect(b.textContent).toContain("Name → Bild");
    expect(a.getAttribute("aria-selected")).toBe("true");
    expect(b.getAttribute("aria-selected")).toBe("false");
  });

  it("clicking the other tab switches the board and keeps it on re-render", () => {
    const root = mount();
    tabs(root)[1].click();
    expect(tabs(root)[1].getAttribute("aria-selected")).toBe("true");
    expect(root.querySelector("[data-stand] [role=tabpanel]")!.getAttribute("data-dir")).toBe("name2pos");
    const again = mount(); // the choice survives a fresh render of the page
    expect(again.querySelector("[data-stand] [role=tabpanel]")!.getAttribute("data-dir")).toBe("name2pos");
    tabs(again)[0].click();
  });

  it("arrow keys move between the tabs", () => {
    const root = mount();
    tabs(root)[0].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(tabs(root)[1].getAttribute("aria-selected")).toBe("true");
    tabs(root)[1].dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(tabs(root)[0].getAttribute("aria-selected")).toBe("true");
  });

});

describe("way back", () => {
  it("the way back to Inlay Sessions sits above the header, as on every other page", () => {
    const root = document.createElement("div");
    homePage(root, notesApp());
    const back = root.querySelector<HTMLAnchorElement>("a.back")!;
    expect(back.getAttribute("href")).toBe("#/");
    expect(back.textContent).toContain("Inlay Sessions");
    expect(back.closest(".home-head")).toBeNull();
    expect(back.nextElementSibling!.classList.contains("home-head")).toBe(true);
  });
});
