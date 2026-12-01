// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { dataPage } from "./data-page";
import { shellCtx } from "./testing/shell-ctx";
import { testTool } from "./testing/test-tool";
import { defaultWhole, exportJson } from "./whole";

const file = (text: string) => ({ text: async () => text }) as unknown as File;
async function importText(root: HTMLElement, text: string) {
  const input = root.querySelector<HTMLInputElement>("[data-import]")!;
  Object.defineProperty(input, "files", { value: [file(text)], configurable: true });
  input.dispatchEvent(new Event("change"));
  await new Promise((r) => setTimeout(r, 0));
}

describe("data page", () => {
  it("shows storage, safety and backup with what a backup contains", () => {
    const ctx = shellCtx();
    ctx.whole.shared.practice.log.push({ start: 0, end: 1000, tool: "test.b" });
    const root = document.createElement("div");
    dataPage(root, ctx);
    expect(root.querySelector("[aria-current='page']")!.textContent).toBe("Daten");
    expect(root.querySelector("[data-usage]")).not.toBeNull();
    expect(root.querySelector("[data-breakdown]")!.textContent).toContain("Test Tool");
    expect(root.querySelector("[data-probe-ls]")).not.toBeNull();
    expect(root.querySelector("[data-backup-contains]")!.textContent).toContain("1 Übungsphase");
    expect(root.querySelector("[data-last-export]")!.textContent).toBe("noch nie");
  });

  it("export records the time, saves and names the file after Inlay Sessions", () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    URL.createObjectURL = vi.fn(() => "blob:x");
    let name = "";
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download;
    });
    dataPage(root, ctx);
    root.querySelector<HTMLButtonElement>("[data-export]")!.click();
    expect(ctx.whole.shared.lastExport).not.toBeNull();
    expect(ctx.save).toHaveBeenCalled();
    expect(name).toMatch(/^inlay-sessions-\d{4}-\d{2}-\d{2}\.json$/);
    click.mockRestore();
  });

  // moved from NoteLearner's regression tests
  it("does not revoke the download URL synchronously", () => {
    vi.useFakeTimers();
    const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const root = document.createElement("div");
    dataPage(root, shellCtx());
    root.querySelector<HTMLButtonElement>("[data-export]")!.click();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(revoke).toHaveBeenCalledWith("blob:x");
    vi.useRealTimers();
    click.mockRestore();
  });

  it("imports a backup after confirming and replaces everything", async () => {
    const tools = [testTool()];
    const ctx = shellCtx(tools);
    const next = defaultWhole(tools);
    next.tools.test = { n: 9, rows: [] };
    const root = document.createElement("div");
    dataPage(root, ctx);
    window.confirm = vi.fn(() => true);
    await importText(root, exportJson(next, tools));
    expect(ctx.replace).toHaveBeenCalled();
    expect(ctx.whole.tools.test).toEqual({ n: 9, rows: [] });
    expect(ctx.onLocale).toHaveBeenCalled();
    expect(root.querySelector(".msg")!.textContent).toBe("Import übernommen");
  });

  it("refuses a file that is no backup and leaves the data alone", async () => {
    const ctx = shellCtx();
    const root = document.createElement("div");
    dataPage(root, ctx);
    await importText(root, "{nope");
    expect(ctx.replace).not.toHaveBeenCalled();
    expect(root.querySelector(".msg")!.textContent).toContain("kein gültiges JSON");
  });

  it("with IndexedDB lists every store with its count and the schema", async () => {
    const ctx = shellCtx(undefined, undefined, {
      storage: "indexeddb",
      stats: vi.fn(async () => ({ stores: { state: 4, practice: 2, "test.rows": 7 }, version: 1 })),
    });
    const root = document.createElement("div");
    dataPage(root, ctx);
    await new Promise((r) => setTimeout(r, 0));
    expect(root.querySelector("[data-store='test.rows'] td:last-child")!.textContent).toBe("7");
    expect(root.querySelector("[data-db-meta]")!.textContent).toContain("1");
  });
});
