// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { homePage } from "./home";
import { setLocale } from "./i18n";
import { shellCtx } from "./testing/shell-ctx";

const DAY = 86_400_000;
afterEach(() => {
  setLocale("de", "en");
  vi.useRealTimers();
});

describe("shell start page", () => {
  it("shows the name and the claim, in English in both languages", () => {
    for (const lang of ["de", "en"] as const) {
      setLocale(lang, "en");
      const root = document.createElement("div");
      homePage(root, shellCtx());
      expect(root.querySelector("h1")!.textContent).toContain("Inlay Sessions");
      expect(root.textContent).toContain("guitar practice that measures, not judges.");
    }
  });

  it("has one tile per tool with its name, blurb and summary, linking to the tool", () => {
    const root = document.createElement("div");
    homePage(root, shellCtx());
    const tiles = root.querySelectorAll<HTMLAnchorElement>("[data-tool-tile]");
    expect(tiles).toHaveLength(1);
    expect(tiles[0].getAttribute("href")).toBe("#/test");
    expect(tiles[0].textContent).toContain("Test Tool");
    expect(tiles[0].textContent).toContain("for shell tests");
    expect(tiles[0].textContent).toContain("0 done");
  });

  it("key 1 opens the first tool", () => {
    const root = document.createElement("div");
    document.body.append(root);
    const cleanup = homePage(root, shellCtx());
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    expect(location.hash).toBe("#/test");
    cleanup?.();
    root.remove();
  });

  it("after a change and leaving the page, key 1 no longer opens a tool (solfège answers Do with 1)", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    const cleanup = homePage(root, ctx);
    const sel = root.querySelector<HTMLSelectElement>("[data-naming]")!;
    sel.value = "solfege";
    sel.dispatchEvent(new Event("change"));
    cleanup?.();
    location.hash = "#/somewhere";
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    expect(location.hash).toBe("#/somewhere");
  });

  it("switching the language stores it, saves and rebuilds", () => {
    // boot's onLocale applies the stored settings; do the same here
    const ctx = shellCtx(undefined, undefined, { onLocale: vi.fn(() => setLocale(ctx.whole.shared.settings.lang, "en")) });
    const root = document.createElement("div");
    homePage(root, ctx);
    const sel = root.querySelector<HTMLSelectElement>("[data-lang]")!;
    sel.value = "en";
    sel.dispatchEvent(new Event("change"));
    expect(ctx.whole.shared.settings.lang).toBe("en");
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.onLocale).toHaveBeenCalled();
    expect(root.querySelector("[data-lang]")!.closest("label")!.textContent).toContain("Language");
  });

  it("switching design and note names stores them", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    homePage(root, ctx);
    const change = (sel: string, v: string) => {
      const el = root.querySelector<HTMLSelectElement>(sel)!;
      el.value = v;
      el.dispatchEvent(new Event("change"));
    };
    change("[data-theme-select]", "dark");
    change("[data-naming]", "solfege");
    expect(ctx.whole.shared.settings.theme).toBe("dark");
    expect(ctx.whole.shared.settings.naming).toBe("solfege");
  });

  it("shows this week's practice time and links to practice time and data", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    const ctx = shellCtx();
    ctx.whole.shared.practice.log.push({ start: Date.now() - 3_600_000, end: Date.now() - 1_800_000, tool: "test.b" });
    const root = document.createElement("div");
    homePage(root, ctx);
    expect(root.querySelector("[data-week]")!.textContent).toBe("30 min");
    expect(root.querySelector("a[href='#/zeit']")).not.toBeNull();
    expect(root.querySelector("a[href='#/daten']")).not.toBeNull();
  });

  it("reminds of a backup once there is data and none for 14 days", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    homePage(root, ctx);
    expect(root.querySelector("[data-backup-hint]")).toBeNull(); // nothing to back up yet
    ctx.whole.shared.practice.log.push({ start: 0, end: 1000, tool: "test.b" });
    ctx.whole.shared.lastExport = Date.now() - 15 * DAY;
    homePage(root, ctx);
    expect(root.querySelector("[data-backup-hint]")!.getAttribute("href")).toBe("#/daten");
    expect(root.querySelector(".lede-row .lede")).not.toBeNull(); // moved from NoteLearner: hint and claim share a row
    expect(root.querySelector(".lede-row [data-backup-hint]")).not.toBeNull();
    ctx.whole.shared.lastExport = Date.now() - 2 * DAY;
    homePage(root, ctx);
    expect(root.querySelector("[data-backup-hint]")).toBeNull();
  });

  // moved from NoteLearner's eval tests: the warning covers the whole state now
  it("warns above 80 % localStorage usage, not for a fresh state", () => {
    const fresh = document.createElement("div");
    homePage(fresh, shellCtx());
    expect(fresh.textContent).not.toContain("Speicher fast voll");
    const ctx = shellCtx();
    ctx.whole.tools.test = { n: 1, rows: Array.from({ length: 300_000 }, (_, i) => 1764500000000 + i) };
    const root = document.createElement("div");
    homePage(root, ctx);
    expect(root.querySelector(".warn a")!.getAttribute("href")).toBe("#/daten");
    expect(root.textContent).toContain("Speicher fast voll");
  });
});
