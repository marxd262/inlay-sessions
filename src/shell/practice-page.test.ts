// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { practicePage } from "./practice-page";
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
  it("shows totals, 30 day chart, time per tool and the full log", () => {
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
    expect(root.querySelectorAll("[data-entry]")).toHaveLength(4);
    expect(root.querySelector("[data-entry]")!.textContent).toContain("Test Tool · Bee");
  });

  it("shows a note with a way back when nothing is recorded", () => {
    const root = document.createElement("div");
    practicePage(root, shellCtx());
    expect(root.querySelector(".empty")).not.toBeNull();
    expect(root.querySelector(".empty-state a")!.getAttribute("href")).toBe("#/");
  });

  it("deletes an entry after confirming and updates the totals", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    window.confirm = vi.fn(() => true); // happy-dom has no confirm()
    root.querySelector<HTMLButtonElement>("[data-entry] [data-del]")!.click();
    expect(ctx.whole.shared.practice.log).toHaveLength(3);
    expect(ctx.save).toHaveBeenCalled();
    expect(root.querySelectorAll("[data-entry]")).toHaveLength(3);
    expect(root.querySelector("[data-stat='today']")!.textContent).toBe("0 min");
  });

  it("edits start, end and area of an entry", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    root.querySelector<HTMLButtonElement>("[data-entry] [data-edit]")!.click();
    const form = root.querySelector<HTMLElement>("[data-edit-form]")!;
    form.querySelector<HTMLInputElement>("[data-end]")!.value = "09:30";
    form.querySelector<HTMLSelectElement>("[data-tool]")!.value = "test.other";
    form.querySelector<HTMLButtonElement>("[data-save]")!.click();
    const e = ctx.whole.shared.practice.log.find((i) => i.tool === "test.other" && new Date(i.start).getDate() === 3)!;
    expect(e.end - e.start).toBe(30 * 60_000);
    expect(root.querySelector("[data-stat='today']")!.textContent).toBe("30 min");
  });

  it("refuses an end before the start and keeps the form open", () => {
    const ctx = seeded();
    const root = document.createElement("div");
    practicePage(root, ctx);
    root.querySelector<HTMLButtonElement>("[data-entry] [data-edit]")!.click();
    root.querySelector<HTMLInputElement>("[data-edit-form] [data-end]")!.value = "08:00";
    root.querySelector<HTMLButtonElement>("[data-edit-form] [data-save]")!.click();
    expect(root.querySelector("[data-edit-form]")).not.toBeNull();
    expect(root.querySelector("[data-edit-error]")!.textContent).not.toBe("");
    expect(ctx.whole.shared.practice.log[0].end - ctx.whole.shared.practice.log[0].start).toBe(24 * 60_000);
  });
});
