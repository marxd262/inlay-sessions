// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { durationText } from "../shared/fmt";
import { practicePage, renderToolPractice } from "./practice-page";
import { periodTotals } from "./practice-stats";
import { shellCtx } from "./testing/shell-ctx";

afterEach(() => vi.useRealTimers());

function seeded() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-03T12:00:00"));
  const ctx = shellCtx();
  const at = (d: string) => new Date(d).getTime();
  ctx.whole.shared.practice.log.push(
    { start: at("2026-12-03T09:00:00"), end: at("2026-12-03T09:24:00"), tool: "test.b" },
    { start: at("2026-12-02T18:00:00"), end: at("2026-12-02T18:40:00"), tool: "test.other" },
    { start: at("2026-11-20T18:00:00"), end: at("2026-11-20T19:00:00"), tool: "shell" },
    { start: at("2026-09-01T18:00:00"), end: at("2026-09-01T18:30:00"), tool: "test.b" },
  );
  return ctx;
}

describe("practice time page", () => {
  it("shows totals, 30 day chart and time per tool", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    expect(root.querySelector("[data-stat='today']")!.textContent).toBe("24 min");
    expect(root.querySelector("[data-stat='d7']")!.textContent).toBe("1 h 4 min");
    expect(root.querySelector("[data-stat='all']")!.textContent).toBe("2 h 34 min");
    expect(root.querySelectorAll("[data-day]")).toHaveLength(30);
    const byTool = root.querySelector("[data-bytool]")!.textContent!;
    expect(byTool).toContain("Test Tool 1 h 34 min");
    expect(byTool).toContain("Inlay Sessions 1 h");
    expect(root.querySelectorAll("[data-entry]")).toHaveLength(0); // the list is on the log page
    expect(root.querySelector("a[href='#/log']")).not.toBeNull();
  });

  it("figures equal the shared statistics", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    const p = periodTotals(ctx.whole.shared.practice.log, Date.now());
    expect(root.querySelector("[data-stat='d30']")!.textContent).toBe(durationText(p.d30));
  });

  it("bars per tool in the tool's colour", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    expect(root.querySelector<HTMLElement>("[data-bytool] .bytool-bar span")!.style.background).toBe("var(--tool-1)");
    expect(root.querySelector<HTMLElement>(".seg")!.style.background).toMatch(/var\(--tool-(1|other)\)/);
  });

  it("a tool's own practice view splits only the last 30 days, as its heading says", () => {
    const ctx = seeded();
    const el = document.createElement("div");
    renderToolPractice(el, ctx.whole, ctx.tools, "test");
    const split = el.querySelector(".split")!.textContent!;
    expect(split).toContain("24 min"); // test.b in the last 30 days; the 30 min of 1 September are older
    expect(split).not.toContain("54 min");
  });

  it("shows a note with a way back when nothing is recorded", () => {
    const root = document.createElement("div");
    practicePage(root, shellCtx());
    expect(root.querySelector(".empty")).not.toBeNull();
    expect(root.querySelector(".empty-state a")!.getAttribute("href")).toBe("#/");
  });

});
