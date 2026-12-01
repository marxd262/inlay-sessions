// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultState } from "../core/store";
import { homePage } from "./home";
import { setLocale } from "./i18n";
import { sessionPage } from "./session";
import { notesApp } from "../core/testutil";

afterEach(() => setLocale({ lang: "de", naming: "en" }));

describe("language and note-name switch", () => {
  it("solfège: digit keys answer in the session", () => {
    setLocale({ lang: "de", naming: "solfege" });
    const state = defaultState();
    state.settings.cardTypes = ["pos2name"];
    const root = document.createElement("div");
    document.body.replaceChildren(root);
    const cleanup = sessionPage("learn")(root, notesApp(state, { save: vi.fn(() => true) }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "3" }));
    expect(Object.values(state.cards).reduce((n, c) => n + c.attempts.length, 0)).toBe(1);
    expect([...root.querySelectorAll("[data-names] button")].map((b) => b.textContent)).toContain("Sol");
    cleanup?.();
  });
});
