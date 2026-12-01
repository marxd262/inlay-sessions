// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { homePage } from "./home";
import { setLocale } from "./i18n";
import { durationText } from "../shared/fmt";
import { periodTotals } from "./practice-stats";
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

  it("fresh start page: no practice yet", () => {
    const root = document.createElement("div");
    homePage(root, shellCtx());
    for (const k of ["today", "d7", "d30"]) expect(root.querySelector(`[data-stat='${k}']`)!.textContent).toBe("0 min");
    expect(root.querySelector("[data-stat='streak']")!.textContent).toBe("0 Tage");
    expect(root.querySelectorAll("[data-year] [data-level='0']:not([data-future])")).toHaveLength(371 - root.querySelectorAll("[data-year] [data-future]").length);
    expect(root.querySelectorAll("[data-year] [data-cell]:not([data-level='0'])")).toHaveLength(0);
    expect(root.querySelectorAll("[data-week-legend] .split-item")).toHaveLength(0);
  });

  it("the Allgemein tile: practice time, guitar and data, key n+1", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    document.body.append(root);
    const cleanup = homePage(root, ctx);
    const tile = root.querySelector<HTMLElement>("[data-general-tile]")!;
    expect([...tile.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["#/zeit", "#/gitarre", "#/daten"]);
    expect(tile.querySelector("[data-general='gitarre']")!.textContent).toContain("nicht eingerichtet");
    expect(tile.querySelector("[data-general='daten']")!.textContent).toContain("noch kein Backup");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "2" }));
    expect(location.hash).toBe("#/zeit");
    cleanup?.();
    root.remove();
    ctx.whole.shared.settings.input = { deviceId: "h", deviceLabel: "Helix LT", channel: 1, gateDb: -50 };
    ctx.whole.shared.lastExport = Date.now() - 3 * 86_400_000;
    homePage(root, ctx);
    expect(root.querySelector("[data-general='gitarre']")!.textContent).toContain("Helix LT · Kanal 1");
    expect(root.querySelector("[data-general='daten']")!.textContent).toContain("Backup vor 3 Tagen");
  });

  it("figures, week and year from the practice log", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    const ctx = shellCtx();
    const log = ctx.whole.shared.practice.log;
    log.push({ start: Date.now() - 3_600_000, end: Date.now() - 1_800_000, tool: "test.b" });
    log.push({ start: new Date("2026-12-02T18:00:00").getTime(), end: new Date("2026-12-02T18:10:00").getTime(), tool: "shell" });
    const root = document.createElement("div");
    homePage(root, ctx);
    expect(root.querySelector("[data-stat='today']")!.textContent).toBe("30 min");
    expect(root.querySelector("[data-stat='d7']")!.textContent).toBe(durationText(periodTotals(log, Date.now()).d7));
    expect(root.querySelector("[data-stat='streak']")!.textContent).toBe("2 Tage");
    expect(root.querySelectorAll("[data-week] [data-day]")).toHaveLength(7);
    expect(root.querySelector<HTMLElement>("[data-week] .seg")).not.toBeNull();
    const legend = root.querySelector("[data-week-legend]")!.textContent!;
    expect(legend).toContain("Test Tool 30 min");
    expect(legend).toContain("Inlay Sessions 10 min");
    const year = root.querySelector<HTMLElement>("[data-year]")!;
    expect(year.querySelectorAll("[data-cell]")).toHaveLength(371);
    expect(year.getAttribute("aria-label")).toContain("2");
    expect(root.querySelector("[data-year-head]")!.textContent).toContain("2 Tage geübt");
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

  it("month names sit over the week a month starts in", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    const root = document.createElement("div");
    homePage(root, shellCtx());
    const labels = [...root.querySelectorAll<HTMLElement>(".year-months span")].map((s) => [s.textContent, s.style.gridColumn]);
    expect([labels[0][0]!.slice(0, 3), labels[0][1]]).toEqual(["Dez", "1"]); // the first week starts on Monday, 1 December 2025
    expect([labels[1][0]!.slice(0, 3), labels[1][1]]).toEqual(["Jan", "5"]); // 1 January 2026 is in the fifth week
    expect(labels).toHaveLength(13);
  });

  it("the year's level colours apply to the year only, not to the guitar page's level rows", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).not.toMatch(/^\[data-level=/m);
  });

  it("an imported device name is shown as text, never as markup", () => {
    const ctx = shellCtx();
    ctx.whole.shared.settings.input = { deviceId: "x", deviceLabel: '<img src=x onerror="alert(1)">', channel: 1, gateDb: -50 };
    const root = document.createElement("div");
    homePage(root, ctx);
    const line = root.querySelector("[data-general='gitarre']")!;
    expect(line.querySelector("img")).toBeNull();
    expect(line.textContent).toContain("<img src=x");
  });
});
