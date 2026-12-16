// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultShared } from "./whole";
import { mountTracker } from "./tracker";

let tool = "karten";
let tracker: ReturnType<typeof mountTracker>;
let app: { shared: ReturnType<typeof defaultShared>; save: () => boolean };

const bar = () => document.querySelector<HTMLElement>(".tool-bar")!;
const click = (sel: string) => bar().querySelector<HTMLElement>(sel)!.click();
/** Opens a slot's panel, unless it is open already. */
const panel = (id: "auto" | "stopwatch" | "timer") => {
  const b = bar().querySelector<HTMLElement>(`[data-slot="${id}"] [data-open]`)!;
  if (b.getAttribute("aria-expanded") === "false") b.click();
};
const value = (id: string) => bar().querySelector<HTMLElement>(`[data-slot="${id}"] [data-value]`)!;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-01T10:00:00"));
  tool = "karten";
  document.body.replaceChildren();
  app = { shared: defaultShared(), save: vi.fn(() => true) };
  tracker = mountTracker(app, () => tool);
});
afterEach(() => {
  tracker.destroy();
  vi.useRealTimers();
});

describe("practice bar", () => {
  it("shows today and runs the stopwatch", () => {
    expect(bar().textContent).toContain("Heute");
    panel("stopwatch");
    click("[data-sw-toggle]");
    vi.advanceTimersByTime(125_000);
    expect(bar().querySelector("[data-sw]")!.textContent).toBe("02:05");
    click("[data-sw-toggle]");
    expect(app.shared.practice.log).toEqual([{ start: Date.now() - 125_000, end: Date.now(), tool: "karten" }]);
    expect(value("auto").textContent).toBe("2 min");
    panel("auto");
    expect(bar().querySelector("[data-today]")!.textContent).toBe("2 min");
  });
  it("collapses to a pill that opens it again, and saves the state", () => {
    click("[data-collapse]");
    expect(bar().classList.contains("collapsed")).toBe(true);
    expect(app.shared.settings.tracker.collapsed).toBe(true);
    expect(app.save).toHaveBeenCalled();
    click("[data-pill]");
    expect(bar().classList.contains("collapsed")).toBe(false);
    expect(app.shared.settings.tracker.collapsed).toBe(false);
  });
  it("the pill shows a running timer or stopwatch instead of today", () => {
    const pill = () => bar().querySelector("[data-pill]")!.textContent;
    expect(pill()).toBe("0 min heute");
    panel("stopwatch");
    click("[data-sw-toggle]");
    vi.advanceTimersByTime(3000);
    expect(pill()).toBe("00:03");
    panel("timer");
    click("[data-preset='5']");
    click("[data-tm-toggle]");
    click("[data-collapse]");
    vi.advanceTimersByTime(1000);
    expect(pill()).toBe("00:04 · 04:59");
    click('[data-slot="stopwatch"] [data-toggle]');
    vi.advanceTimersByTime(1000);
    expect(pill()).toBe("04:58");
  });
  it("an idle tab does not write; activity or a running clock does", () => {
    const save = app.save as ReturnType<typeof vi.fn>;
    save.mockClear();
    vi.advanceTimersByTime(65_000);
    expect(save).not.toHaveBeenCalled();
    tracker.ping();
    vi.advanceTimersByTime(30_000);
    expect(save).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(60_000);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("while auto tracking counts, pill and bar show the running phase", () => {
    click("[data-collapse]");
    const pill = () => bar().querySelector("[data-pill]")!.textContent;
    tracker.ping();
    vi.advanceTimersByTime(10_000);
    tracker.ping();
    vi.advanceTimersByTime(5000);
    expect(pill()).toBe("00:15");
    expect(value("auto").textContent).toBe("00:15");
    vi.advanceTimersByTime(20_000); // idle: the phase ended at the last ping
    expect(pill()).toContain("heute");
    expect(value("auto").textContent).toBe("0 min");
  });
  it("quiet only covers the times: under the cover they keep counting", () => {
    tracker.quiet(true);
    tracker.ping();
    vi.advanceTimersByTime(10_000);
    tracker.ping();
    vi.advanceTimersByTime(5000);
    expect(bar().hasAttribute("data-quiet")).toBe(true);
    expect(value("auto").textContent).toBe("00:15");
    tracker.quiet(false);
    expect(value("auto").textContent).toBe("00:15");
  });
  it("pausing or changing the tool stops auto tracking at once", () => {
    tracker.ping();
    vi.advanceTimersByTime(5000);
    tracker.pauseAuto();
    expect(bar().querySelector('[data-slot="auto"]')!.classList.contains("running")).toBe(false);
    expect(app.shared.practice.log[0].end - app.shared.practice.log[0].start).toBe(5000);
    tracker.ping();
    vi.advanceTimersByTime(3000);
    tool = "drill";
    tracker.route("karten");
    expect(bar().querySelector('[data-slot="auto"]')!.classList.contains("running")).toBe(false);
    expect(app.shared.practice.log.at(-1)!.end - app.shared.practice.log.at(-1)!.start).toBe(3000);
  });
  it("auto tracking can be switched off", () => {
    tracker.ping();
    vi.advanceTimersByTime(10_000);
    tracker.ping();
    expect(app.shared.practice.log).toHaveLength(1);
    panel("auto"); // a look at today changes nothing
    expect(app.shared.settings.tracker.auto).toBe(true);
    expect(bar().querySelector<HTMLInputElement>("[data-auto]")!.checked).toBe(true);
    click("[data-auto]");
    expect(app.shared.settings.tracker.auto).toBe(false);
    expect(bar().querySelector('[data-slot="auto"]')!.classList.contains("running")).toBe(false);
    vi.advanceTimersByTime(120_000);
    tracker.ping();
    expect(app.shared.practice.log).toHaveLength(1);
  });
  it("timer preset runs out, flashes once and logs its time", () => {
    panel("timer");
    click("[data-preset='5']");
    click("[data-tm-toggle]");
    vi.advanceTimersByTime(5 * 60_000 + 1000);
    expect(bar().classList.contains("flash")).toBe(true);
    expect(app.shared.practice.log.reduce((n, i) => n + i.end - i.start, 0)).toBe(5 * 60_000);
    expect(bar().querySelector("[data-tm]")!.textContent).toBe("00:00");
  });
  it("splits a running stopwatch when the tool changes, and the panel closes", () => {
    panel("stopwatch");
    click("[data-sw-toggle]");
    vi.advanceTimersByTime(10_000);
    tool = "drill";
    tracker.route("karten");
    expect(bar().querySelector<HTMLElement>("[data-panel]")!.hidden).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(value("stopwatch").textContent).toBe("00:15");
    click('[data-slot="stopwatch"] [data-toggle]');
    expect(app.shared.practice.log.map((i) => [i.tool, i.end - i.start])).toEqual([["karten", 10_000], ["drill", 5000]]);
  });
  it("a paused stopwatch stays in the bar and goes on with one click; reset leaves the icon", () => {
    expect(value("stopwatch").hidden).toBe(true);
    panel("stopwatch");
    click("[data-sw-toggle]");
    vi.advanceTimersByTime(20_000);
    click("[data-sw-toggle]");
    click('[data-slot="stopwatch"] [data-open]'); // panel closed
    vi.advanceTimersByTime(60_000);
    expect(value("stopwatch").textContent).toBe("00:20");
    click('[data-slot="stopwatch"] [data-toggle]');
    vi.advanceTimersByTime(5000);
    expect(value("stopwatch").textContent).toBe("00:25");
    panel("stopwatch");
    click("[data-sw-reset]");
    expect(value("stopwatch").hidden).toBe(true);
  });
  it("a timer that ran out while collapsed flashes and keeps 00:00 until it is reset", () => {
    panel("timer");
    click("[data-preset='5']");
    click("[data-tm-toggle]");
    click("[data-collapse]");
    vi.advanceTimersByTime(5 * 60_000 + 1000);
    expect(bar().classList.contains("flash")).toBe(true);
    bar().classList.remove("flash");
    vi.advanceTimersByTime(60_000);
    expect(bar().classList.contains("flash")).toBe(false); // once
    click("[data-pill]");
    expect(value("timer").textContent).toBe("00:00");
    click('[data-slot="timer"] [data-toggle]'); // the same time once more
    vi.advanceTimersByTime(1000);
    expect(value("timer").textContent).toBe("04:59");
    panel("timer");
    click("[data-tm-reset]");
    expect(value("timer").hidden).toBe(true);
    expect(bar().querySelector("[data-tm]")!.textContent).toBe("05:00"); // ready for the same time again
  });
  it("a timer that was set but not started shows in its panel only; without a preset it runs 10 minutes", () => {
    panel("timer");
    expect(bar().querySelector("[data-tm]")!.textContent).toBe("10:00");
    click("[data-preset='15']");
    expect(bar().querySelector("[data-tm]")!.textContent).toBe("15:00");
    expect(bar().querySelector("[data-preset='15']")!.getAttribute("aria-pressed")).toBe("true");
    expect(value("timer").hidden).toBe(true);
    click("[data-tm-toggle]");
    vi.advanceTimersByTime(1000);
    expect(value("timer").textContent).toBe("14:59");
    click("[data-preset='5']"); // another time stops it
    expect(app.shared.practice.timer.since).toBeNull();
    expect(value("timer").hidden).toBe(true);
  });
  it("the button in the panel says what it does next", () => {
    panel("stopwatch");
    const label = () => bar().querySelector("[data-sw-toggle]")!.textContent;
    expect(label()).toBe("Start");
    click("[data-sw-toggle]");
    vi.advanceTimersByTime(2000);
    expect(label()).toBe("Pause");
    click("[data-sw-toggle]");
    expect(label()).toBe("Weiter");
  });
});
