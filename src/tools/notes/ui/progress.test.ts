// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { defaultState } from "../core/store";
import { renderToolPractice } from "../../../shell/practice-page";
import { notesTool } from "../tool";
import { progressPage, progressTimePage } from "./progress";
import { notesApp } from "../core/testutil";

describe("progressPage", () => {
  // replaces NoteLearner's "both tabs link to each other": practice time and data are the shell's pages now
  it("tabs: notes and Notes practice time only; back leads to the Notes start", () => {
    const root = document.createElement("div");
    progressPage(root, notesApp());
    const hrefs = [...root.querySelectorAll<HTMLAnchorElement>("[data-tabs] a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["#/notes/fortschritt", "#/notes/fortschritt/zeit"]);
    expect(root.querySelector("[data-tabs] a[aria-current='page']")!.getAttribute("href")).toBe("#/notes/fortschritt");
    expect(root.querySelector("a.back")!.getAttribute("href")).toBe("#/notes");
    expect(root.querySelector("a.back")!.textContent!.trim()).toBe("Inlay Notes"); // names where it leads, not "Start"
  });
  it("the unlock order is folded away: 78 rows must not outweigh the heatmaps", () => {
    const root = document.createElement("div");
    progressPage(root, notesApp());
    const details = root.querySelector("[data-order]")!.closest("details")!;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Reihenfolge der Freischaltung");
  });
  it("shows the stand per direction, with the cards that hold up written on their boards", () => {
    const root = document.createElement("div");
    progressPage(root, notesApp());
    const blocks = [...root.querySelectorAll<HTMLElement>(".stand-dir")];
    expect(blocks.map((b) => b.dataset.standDir)).toEqual(["pos2name", "name2pos"]);
    // each block is followed by its own board, and the start cards all hold up: their notes are written on it
    for (const b of blocks) expect(b.nextElementSibling!.matches("svg.fretboard") && !!b.nextElementSibling!.querySelector("text.mark-tag")).toBe(true);
  });
  it("shows three heatmaps and the unlock list with statuses", () => {
    const state = defaultState();
    for (let i = 0; i < 3; i++)
      (state.cards["gtr6-std:pos2name:0:0"] ??= { attempts: [], total: 0, wrong: 0, firstSeen: 0 }).attempts.push({ ts: 0, ms: 500, correct: true });
    const root = document.createElement("div");
    progressPage(root, notesApp(state, { save: vi.fn() }));
    expect(root.querySelectorAll("svg.fretboard")).toHaveLength(3);
    const rows = root.querySelectorAll("[data-order] tbody tr");
    expect(rows).toHaveLength(78);
    expect(rows[0].querySelectorAll(".st-done")).toHaveLength(1);  // pos2name seated
    expect(rows[1].querySelectorAll(".st-cur")).toHaveLength(2);   // unlocked, not seated
    expect(rows[12].querySelectorAll(".st-next")).toHaveLength(2); // locked
    // locked positions are grey heat marks, 78 marks per board
    expect(root.querySelectorAll("svg.fretboard")[0].querySelectorAll("circle.mark.heat")).toHaveLength(78);
  });
  it("the text→name heatmap has its own colours", () => {
    const state = defaultState();
    for (let i = 0; i < 3; i++)
      (state.cards["gtr6-std:text2name:0:0"] ??= { attempts: [], total: 0, wrong: 0, firstSeen: 0 }).attempts.push({ ts: 0, ms: 500, correct: true });
    const root = document.createElement("div");
    progressPage(root, notesApp(state, { save: vi.fn() }));
    expect(root.querySelectorAll("h2")[1].textContent).toMatch(/^Text → Name · /);
    const first = (board: number) => root.querySelectorAll("svg.fretboard")[board].querySelector("circle.mark.heat")!.outerHTML;
    expect(first(1)).not.toBe(first(0)); // text→name seated there, position→name never answered
  });

  it("a row for Alle Stellen with 12 cells", () => {
    const state = defaultState();
    const root = document.createElement("div");
    progressPage(root, notesApp(state, { save: vi.fn() }));
    const heads = [...root.querySelectorAll("h2")].map((h) => h.textContent);
    expect(heads).toContain("Alle Stellen · 0 / 12 frei");
    const cells = root.querySelectorAll<HTMLElement>("[data-allnote-card]");
    expect(cells).toHaveLength(12);
    expect(cells[0].style.background).toBe(cells[1].style.background); // all locked alike
    for (const t of ["[data-zones]", "[data-allnotes]"]) expect(root.querySelector(t)!.closest(".grid-wrap")).not.toBeNull(); // scrolls by itself on a phone
  });

  it("an answered Alle Stellen card colours its cell", () => {
    const state = defaultState();
    state.unlocked["gtr6-std"].name2pos = [...Array(78).keys()];
    for (let i = 0; i < 3; i++)
      (state.cards["gtr6-std:allnote:4"] ??= { attempts: [], total: 0, wrong: 0, firstSeen: 0 }).attempts.push({ ts: 0, ms: 9000, correct: true });
    const root = document.createElement("div");
    progressPage(root, notesApp(state, { save: vi.fn() }));
    expect([...root.querySelectorAll("h2")].map((h) => h.textContent)).toContain("Alle Stellen · 12 / 12 frei");
    const e = root.querySelector<HTMLElement>("[data-allnote-card=\"gtr6-std:allnote:4\"]")!;
    const c = root.querySelector<HTMLElement>("[data-allnote-card=\"gtr6-std:allnote:0\"]")!;
    expect(e.style.background).not.toBe(c.style.background); // answered vs never answered
  });
});

describe("practice time in Notes", () => {
  it("shows only Notes' areas, links to the log and edits nothing itself", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T12:00:00")); // noon: entries minutes ago are still today
    const app = notesApp();
    const now = Date.now();
    app.shared.practice.log.push(
      { start: now - 3_600_000, end: now - 3_000_000, tool: "notes.karten" },
      { start: now - 2_000_000, end: now - 1_700_000, tool: "notes.drill" },
      { start: now - 1_000_000, end: now - 400_000, tool: "shell" },
      { start: now - 900_000, end: now - 800_000, tool: "vibrato.free" },
    );
    app.practiceView = (el) => renderToolPractice(el, { version: 1, shared: app.shared, tools: {} }, [notesTool], "notes");
    const root = document.createElement("div");
    progressTimePage(root, app);
    expect(root.querySelector("[data-tabs] [aria-current='page']")!.getAttribute("href")).toBe("#/notes/fortschritt/zeit");
    expect(root.querySelector("[data-stat='today']")!.textContent).toBe("15 min");
    const text = root.textContent!;
    expect(text).toContain("Karten");
    expect(text).toContain("Drill");
    expect(text).not.toContain("Inlay Sessions");
    expect(text).not.toContain("Inlay Notes ·"); // inside Notes the area alone names it
    expect(text).not.toContain("vibrato");
    expect(root.querySelector("a[href='#/log']")).not.toBeNull();
    expect(root.querySelector("[data-edit], [data-del]")).toBeNull();
    vi.useRealTimers();
  });
});
