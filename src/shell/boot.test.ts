// @vitest-environment happy-dom
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boot } from "./boot";
import { ShellDb } from "./db";
import { testTool } from "./testing/test-tool";
import { STORAGE_KEY } from "./whole";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 2000) => {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await wait(10);
  expect(ok()).toBe(true);
};
const app = () => document.getElementById("app")!;

let handle: Awaited<ReturnType<typeof boot>> | undefined;
let channels: string[];
const RealChannel = globalThis.BroadcastChannel;

beforeEach(() => {
  document.body.innerHTML = `<div id="app"></div>`;
  localStorage.clear();
  (globalThis as { indexedDB?: IDBFactory }).indexedDB = new IDBFactory();
  channels = [];
  globalThis.BroadcastChannel = class extends RealChannel {
    constructor(name: string) {
      super(name);
      channels.push(name);
    }
  };
  location.hash = "#/";
});
afterEach(() => {
  handle?.destroy();
  handle = undefined;
  globalThis.BroadcastChannel = RealChannel;
});

describe("boot", () => {
  it("renders a tool route and books practice time to <tool>.<area>", async () => {
    const tool = testTool();
    location.hash = "#/test/b";
    handle = await boot([tool], { standalone: false, pwa: false });
    expect(app().querySelector("[data-page]")!.textContent).toBe("b");
    expect(handle.area()).toBe("test.b");
  });

  it("an unknown route goes to the start page", async () => {
    location.hash = "#/nope";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await until(() => location.hash === "#/");
  });

  it("standalone: the start page is the tool's start", async () => {
    location.hash = "#/";
    handle = await boot([testTool()], { standalone: true, pwa: false });
    await until(() => app().querySelector("[data-page]")?.textContent === "start");
    expect(location.hash).toBe("#/test");
  });

  it("bundles quick saves into one write", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    const ctx = handle.ctx("test");
    const spy = vi.spyOn(ShellDb.prototype, "save");
    ctx.state.n = 1;
    ctx.save();
    ctx.state.n = 2;
    ctx.save();
    expect(spy).not.toHaveBeenCalled();
    await until(() => spy.mock.calls.length === 1);
    await wait(300);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it("takes over another tab's save and says so", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    const other = await ShellDb.open(indexedDB, [testTool()]);
    const w = (await other.load()) ?? structuredClone(handle.whole());
    w.tools.test = { n: 42, rows: [] };
    await other.replaceAll(w);
    new RealChannel("inlay-sessions").postMessage("saved");
    await until(() => (handle!.ctx("test").state as { n: number }).n === 42);
    expect(document.querySelector("[data-notice]")!.textContent).toMatch(/Tab|tab/);
  });

  it("takes over old data once on the first start and says so", async () => {
    localStorage.setItem("old-test", JSON.stringify({ n: 7, rows: [1] }));
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    expect(handle.ctx("test").state).toEqual({ n: 7, rows: [1] });
    expect(handle.whole().shared.migrated["old-test"]).toBeTypeOf("number");
    expect(document.querySelector("[data-notice]")!.textContent).toMatch(/übernommen|carried over/);
    expect(localStorage.getItem("old-test")).toBe(JSON.stringify({ n: 7, rows: [1] })); // the old data stays
  });

  it("talks only on its own channel, never on NoteLearner's", async () => {
    handle = await boot([testTool()], { standalone: false, pwa: false });
    expect(channels).toEqual(["inlay-sessions"]);
  });

  // happy-dom's localStorage keeps the setItem it handed out first, so a refusing write is simulated in the database
  it("shows the banner when storage refuses a save", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    const save = vi.spyOn(ShellDb.prototype, "save").mockRejectedValue(new Error("QuotaExceededError"));
    handle.ctx("test").state.n = 5;
    handle.ctx("test").save();
    const banner = () => document.querySelector<HTMLElement>("[data-save-error]")!;
    await until(() => !banner().hidden);
    expect(banner().textContent).toMatch(/Speichern fehlgeschlagen|Saving failed/);
    save.mockRestore();
  });

  it("without IndexedDB everything is saved under inlay-sessions.v1", async () => {
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = undefined;
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    handle.ctx("test").state.n = 5;
    expect(handle.ctx("test").save()).toBe(true);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).tools.test.n).toBe(5);
  });
});
