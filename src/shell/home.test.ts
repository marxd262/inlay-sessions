// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { homePage } from "./home";
import { setLocale } from "./i18n";
import { durationText } from "../shared/fmt";
import { periodTotals } from "./practice-stats";
import { shellCtx } from "./testing/shell-ctx";
import { testTool } from "./testing/test-tool";
import { defaultWhole } from "./whole";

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

  it("the tiles keep the order the tools are built in, whatever was used last; none is highlighted", () => {
    const tools = [testTool(), { ...testTool(), id: "two" }, { ...testTool(), id: "three" }];
    const whole = defaultWhole(tools);
    whole.shared.practice.log = [{ start: 0, end: 1000, tool: "three.other" }];
    const root = document.createElement("div");
    homePage(root, shellCtx(tools, whole));
    expect([...root.querySelectorAll<HTMLAnchorElement>("[data-tool-tile]")].map((a) => [a.getAttribute("href"), a.getAttribute("aria-keyshortcuts"), a.classList.contains("tool-lead")]))
      .toEqual([["#/test", "1", false], ["#/two", "2", false], ["#/three", "3", false]]);
  });

  it("a tool can send its tile and its key to where it goes on (the metronome's last mode)", () => {
    const tool = { ...testTool(), resume: () => "b" };
    const root = document.createElement("div");
    document.body.append(root);
    const cleanup = homePage(root, shellCtx([tool]));
    expect(root.querySelector("[data-tool-tile]")!.getAttribute("href")).toBe("#/test/b");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "1" }));
    expect(location.hash).toBe("#/test/b");
    cleanup?.();
    root.remove();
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
    expect(root.querySelectorAll("[data-year] [data-level='0']:not([data-future])")).toHaveLength(182 - root.querySelectorAll("[data-year] [data-future]").length);
    expect(root.querySelectorAll("[data-year] [data-cell]:not([data-level='0'])")).toHaveLength(0);
    expect(root.querySelectorAll("[data-week-legend] .split-item")).toHaveLength(0);
  });

  it("the Allgemein tile: practice time, guitar and data, key n+1", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    document.body.append(root);
    const cleanup = homePage(root, ctx);
    const tile = root.querySelector<HTMLElement>("[data-general-tile]")!;
    expect([...tile.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["#/zeit", "#/log", "#/gitarre", "#/daten"]);
    expect(tile.querySelector("[data-general='gitarre']")!.textContent).toContain("nicht eingerichtet");
    expect(tile.querySelector("[data-general='daten']")!.textContent).toContain("noch kein Backup");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "2" }));
    expect(location.hash).toBe("#/zeit");
    cleanup?.();
    root.remove();
    ctx.whole.shared.settings.input = { deviceId: "h", deviceLabel: "Helix LT", channel: 1, gateDb: -50, detector: "yin" };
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
    expect(year.querySelectorAll("[data-cell]")).toHaveLength(182);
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

  it("under the tools: four quiet cards, one per general page, each with its name and what it holds; the group's title is for screen readers only", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    homePage(root, ctx);
    const strip = root.querySelector<HTMLElement>("[data-general-tile]")!;
    expect(strip.classList.contains("tool")).toBe(false); // not styled, hovered or pressed like a tool tile
    expect(strip.querySelector("h2.sr-only")!.textContent).toBe("Allgemein");
    const cards = () => [...root.querySelectorAll("[data-general-tile] li > a")].map((a) => [a.querySelector(".general-name")!.textContent, a.querySelector(".general-value")!.textContent]);
    expect(cards()).toEqual([["Übungszeit", "Statistik und Uhren"], ["Log", "0 Einträge"], ["Gitarre", "nicht eingerichtet"], ["Daten", "noch kein Backup"]]);
    ctx.whole.shared.practice.log.push({ start: 0, end: 60_000, tool: "test.b" });
    homePage(root, ctx);
    expect(cards()[1]).toEqual(["Log", "1 Eintrag"]);
  });

  it("the Allgemein strip is no link itself: its key sits on the practice-time link; the month row is not read out", () => {
    const root = document.createElement("div");
    homePage(root, shellCtx());
    expect(root.querySelector("[data-general-tile]")!.hasAttribute("aria-keyshortcuts")).toBe(false);
    expect(root.querySelector("[data-general='zeit'] a")!.getAttribute("aria-keyshortcuts")).toBe("2");
    expect(root.querySelector(".year-months")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("the first week names its month only when the second does not start one (two names would overlap)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-02-17T12:00:00"));
    const root = document.createElement("div");
    homePage(root, shellCtx());
    const labels = [...root.querySelectorAll<HTMLElement>(".year-months span")].map((s) => [s.textContent!.slice(0, 3), s.style.gridColumn]);
    // 26 weeks from Monday, 24 August 2026: September starts in week 2, so August is not named
    expect(labels).toEqual([["Sep", "2"], ["Okt", "6"], ["Nov", "10"], ["Dez", "15"], ["Jan", "19"], ["Feb", "24"]]);
  });

  it("month names sit over the week a month starts in", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    const root = document.createElement("div");
    homePage(root, shellCtx());
    const labels = [...root.querySelectorAll<HTMLElement>(".year-months span")].map((s) => [s.textContent!.slice(0, 3), s.style.gridColumn]);
    // half a year, 26 weeks from Monday, 8 June 2026
    expect(labels).toEqual([["Jun", "1"], ["Jul", "4"], ["Aug", "8"], ["Sep", "13"], ["Okt", "17"], ["Nov", "21"], ["Dez", "26"]]);
    expect(root.querySelector("[data-calendar] h2")!.textContent).toBe("Letzte 6 Monate");
  });

  it("pages through the practice calendar half a year at a time", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    const ctx = shellCtx();
    ctx.whole.shared.practice.log.push({ start: new Date("2026-04-02T09:00:00").getTime(), end: new Date("2026-04-02T09:20:00").getTime(), tool: "test.b" });
    const root = document.createElement("div");
    homePage(root, ctx);
    const first = () => root.querySelector<HTMLElement>("[data-year] [data-cell]")!.title;
    const prev = () => root.querySelector<HTMLButtonElement>("[data-year-prev]")!;
    const next = () => root.querySelector<HTMLButtonElement>("[data-year-next]")!;
    expect(next().disabled).toBe(true); // nothing newer than now
    expect(first()).toContain("8. Juni 2026");
    const latest = first();
    prev().click(); // the window with 2 April
    expect(first()).not.toBe(latest);
    expect(next().disabled).toBe(false);
    expect(root.querySelector("[data-year-head]")!.textContent).toContain("1 Tag geübt");
    expect(prev().disabled).toBe(true); // no older practice
    next().click();
    expect(first()).toBe(latest);
    homePage(root, ctx); // a new render starts at the newest window again
    expect(first()).toBe(latest);
  });

  it("the year's level colours apply to the year only, not to the guitar page's level rows", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).not.toMatch(/^\[data-level=/m);
  });

  it("an imported device name is shown as text, never as markup", () => {
    const ctx = shellCtx();
    ctx.whole.shared.settings.input = { deviceId: "x", deviceLabel: '<img src=x onerror="alert(1)">', channel: 1, gateDb: -50, detector: "yin" };
    const root = document.createElement("div");
    homePage(root, ctx);
    const line = root.querySelector("[data-general='gitarre']")!;
    expect(line.querySelector("img")).toBeNull();
    expect(line.textContent).toContain("<img src=x");
  });
});
