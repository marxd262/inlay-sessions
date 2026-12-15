// @vitest-environment happy-dom
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boot, holdReasons } from "./boot";
import { ShellDb } from "./db";
import { emptyPractice } from "./practice";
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

  it("tool pages get a practice view of their own tool", async () => {
    // noon: entries minutes ago must still be today (only Date is faked; IndexedDB needs real timers)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-03T12:00:00"));
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    handle.whole().shared.practice.log.push({ start: Date.now() - 600_000, end: Date.now() - 300_000, tool: "test.b" }, { start: Date.now() - 200_000, end: Date.now() - 80_000, tool: "shell" });
    const el = document.createElement("div");
    handle.ctx("test").practiceView(el);
    expect(el.querySelector("[data-stat='today']")!.textContent).toBe("5 min");
    expect(el.textContent).toContain("Bee");
    vi.useRealTimers();
  });

  it("the tuner holds the page under it, and only that one", async () => {
    const held: string[] = [];
    const tool = testTool();
    const page = (name: string) => (root: HTMLElement, ctx: { onHold(cb: (on: boolean) => void): void }) => {
      root.innerHTML = `<p data-page="${name}"></p>`;
      ctx.onHold((on) => held.push(`${name} ${on}`));
    };
    Object.assign(tool.routes, { "": page("start"), b: page("b") });
    const tuner = () => document.querySelector<HTMLElement>('[data-slot="tuner"] [data-open]')!;
    location.hash = "#/test";
    handle = await boot([tool], { standalone: false, pwa: false });
    tuner().click();
    tuner().click();
    expect(held).toEqual(["start true", "start false"]);
    held.length = 0;
    tuner().click();
    location.hash = "#/test/b"; // the panel closes, the page that goes hears nothing of it
    await until(() => app().querySelector("[data-page]")?.getAttribute("data-page") === "b");
    expect(document.querySelector<HTMLElement>("[data-panel]")!.hidden).toBe(true);
    expect(held).toEqual(["start true"]);
    held.length = 0;
    tuner().click();
    expect(held).toEqual(["b true"]);
    handle.ctx("test").onLocale(); // the bar is built anew: the page must not stay held
    expect(held).toEqual(["b true", "b false"]);
    location.hash = "#/"; // a page that asks for nothing
    await until(() => !app().querySelector("[data-page]"));
    held.length = 0;
    tuner().click();
    expect(held).toEqual([]);
  });

  it("quiet covers the bar's times until the page says otherwise; leaving the page or a new bar keeps it right", async () => {
    const tool = testTool();
    location.hash = "#/test";
    handle = await boot([tool], { standalone: false, pwa: false });
    const quiet = () => document.querySelector(".tool-bar")!.hasAttribute("data-quiet");
    expect(quiet()).toBe(false);
    handle.ctx("test").quiet!(true);
    expect(quiet()).toBe(true);
    handle.ctx("test").onLocale(); // a bar built anew (language switch) stays quiet
    expect(quiet()).toBe(true);
    handle.ctx("test").quiet!(false);
    expect(quiet()).toBe(false);
    handle.ctx("test").quiet!(true);
    location.hash = "#/test/b"; // leaving the page ends quiet
    await until(() => app().querySelector("[data-page]")?.getAttribute("data-page") === "b");
    expect(quiet()).toBe(false);
  });

  it("two reasons hold the page once; a page left hears nothing more", () => {
    let page: ((held: boolean) => void) | undefined;
    const held: boolean[] = [];
    const h = holdReasons(() => page);
    page = (on) => held.push(on);
    h.set("tuner", true);
    h.set("play", true);
    h.set("tuner", false);
    expect(held).toEqual([true]);
    h.set("play", false);
    expect(held).toEqual([true, false]);
    h.set("play", true);
    h.clear(); // the page changes while it plays
    page = (on) => held.push(on);
    h.set("play", false);
    expect(held).toEqual([true, false, true]);
  });

  it("the bar has the recorder after the tuner, and keeps the same one when it is built anew", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    const slots = () => [...document.querySelectorAll<HTMLElement>(".tb-slot")].map((s) => s.dataset.slot);
    expect(slots().slice(-2)).toEqual(["tuner", "rec"]);
    handle.ctx("test").onLocale();
    expect(slots().slice(-2)).toEqual(["tuner", "rec"]);
  });

  it("an unknown route goes to the start page", async () => {
    location.hash = "#/nope";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await until(() => location.hash === "#/");
  });

  it("standalone: opening the file starts the tool", async () => {
    history.replaceState(null, "", location.pathname); // no hash, as when the file is opened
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

  it("a save in another tab that does not touch the open tool's page leaves the page running (the metronome keeps playing)", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await wait(50);
    const page = app().querySelector("[data-page]"), state = handle.ctx("test").state;
    const other = await ShellDb.open(indexedDB, [testTool()]);
    const w = (await other.load()) ?? structuredClone(handle.whole());
    w.shared.lastExport = 123; // another tool's save (practice time, its own rows) changes only what this page does not show
    await other.replaceAll(w);
    new RealChannel("inlay-sessions").postMessage("saved");
    await until(() => handle!.whole().shared.lastExport === 123);
    expect(app().querySelector("[data-page]")).toBe(page);
    expect(handle.ctx("test").state).toBe(state); // the page's later writes still land
    expect(document.querySelector("[data-notice]")?.textContent ?? "").not.toMatch(/Tab|tab/);
  });

  it("the pearl paints are on the page while the app runs", async () => {
    handle = await boot([testTool()], { standalone: false, pwa: false });
    expect(document.querySelectorAll("svg[data-pearl-defs]")).toHaveLength(1);
    handle.destroy();
    handle = undefined;
    expect(document.querySelector("svg[data-pearl-defs]")).toBeNull();
  });

  it("the settings gear is on every page, once, and leaves with the app", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    expect(document.querySelectorAll("[data-app-settings-btn]")).toHaveLength(1);
    location.hash = "#/zeit";
    await until(() => handle!.area() === "shell");
    expect(document.querySelectorAll("[data-app-settings-btn]")).toHaveLength(1);
    handle.destroy();
    handle = undefined;
    expect(document.querySelector("[data-app-settings-btn]")).toBeNull();
  });

  it("a setting changed in the menu is stored and the page shows it at once", async () => {
    location.hash = "#/";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await wait(50);
    document.querySelector<HTMLButtonElement>("[data-app-settings-btn]")!.click();
    const lang = document.querySelector<HTMLSelectElement>("[data-lang]")!;
    lang.value = lang.value === "de" ? "en" : "de";
    lang.dispatchEvent(new Event("change", { bubbles: true }));
    expect(handle.whole().shared.settings.lang).toBe(lang.value);
    expect(app().querySelector("h1")!.textContent).toContain("Inlay Sessions");
    expect(app().textContent).toContain(lang.value === "en" ? "Practice time" : "Übungszeit");
  });

  it("changing the design keeps the page running (a playing metronome is not rebuilt); note names and language redraw it", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await wait(50);
    const page = app().querySelector("[data-page]");
    document.querySelector<HTMLButtonElement>("[data-app-settings-btn]")!.click();
    const pick = (sel: string, v: string) => {
      const el = document.querySelector<HTMLSelectElement>(sel)!;
      el.value = v;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    pick("[data-theme-select]", "dark");
    expect(handle.whole().shared.settings.theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(app().querySelector("[data-page]")).toBe(page);
    pick("[data-naming]", "solfege");
    expect(app().querySelector("[data-page]")).not.toBe(page);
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

  it("a clock left running in the old app is stopped at its last save, not counted until now", async () => {
    const tool = testTool();
    const since = Date.now() - 3 * 3_600_000;
    tool.legacy![0].read = async () => ({ state: { n: 1, rows: [] }, shared: { practice: { ...emptyPractice(), stopwatch: { acc: 0, since }, lastSeen: since + 60_000 } } });
    location.hash = "#/test";
    handle = await boot([tool], { standalone: false, pwa: false });
    const p = handle.whole().shared.practice;
    expect(p.stopwatch.since).toBeNull();
    expect(p.stopwatch.acc).toBe(60_000);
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

  it("an import that cannot be saved leaves the app on the data it had", async () => {
    location.hash = "#/daten";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    await wait(50); // happy-dom delivers the hashchange of the line above late: let it re-render before importing
    handle.ctx("test").state.n = 3;
    const next = structuredClone(handle.whole());
    next.tools.test = { n: 99, rows: [] };
    const fail = vi.spyOn(ShellDb.prototype, "replaceAll").mockRejectedValue(new Error("QuotaExceededError"));
    vi.stubGlobal("confirm", () => true);
    const input = document.querySelector<HTMLInputElement>("[data-import]")!;
    Object.defineProperty(input, "files", { value: [new File([JSON.stringify({ ...next, shared: { ...next.shared, practice: { log: [] } } })], "b.json")] });
    input.dispatchEvent(new Event("change"));
    await until(() => !!document.querySelector(".msg")?.textContent, 5000);
    expect(handle.ctx("test").state.n).toBe(3);
    fail.mockRestore();
    vi.unstubAllGlobals();
  });

  it("marks the page's tool on #app, so tool styles stay on their pages", async () => {
    location.hash = "#/test";
    handle = await boot([testTool()], { standalone: false, pwa: false });
    expect(app().dataset.tool).toBe("test");
    location.hash = "#/zeit";
    await until(() => app().dataset.tool === "shell", 1000);
    expect(app().dataset.tool).toBe("shell");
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
