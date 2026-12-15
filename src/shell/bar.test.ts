// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type BarTool, createBar } from "./bar";

let bar: ReturnType<typeof createBar>;
let collapsed = false;
const state = { a: null as string | null, b: null as string | null, aRuns: false, bRuns: false, mark: null as string | null };
const run = vi.fn();
const build = vi.fn();
const onWindow = vi.fn();
const closed = vi.fn();
let closeSelf: () => void;
const tool = (id: "a" | "b", name: string): BarTool => ({
  id, name, icon: `<svg data-icon="${id}"></svg>`,
  value: () => state[id],
  running: () => state[`${id}Runs`],
  toggle: { label: `${name}: Start / Pause`, run, ...(id === "b" ? { look: () => ({ label: "Stopp", icon: `<svg data-icon="stop"></svg>` }) } : {}) },
  ...(id === "b" ? { mark: () => state.mark } : {}),
  panel(el, close) {
    build(id);
    closeSelf = close;
    el.innerHTML = `<button data-in="${id}">x</button><span data-now></span>`;
    return { update: (now) => void (el.querySelector("[data-now]")!.textContent = String(now)), close: () => closed(id) };
  },
});
const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const open = (id: string) => $(`[data-slot="${id}"] [data-open]`);
const press = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
const mouse = (el: HTMLElement) => {
  el.focus();
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
};

beforeEach(() => {
  collapsed = false;
  Object.assign(state, { a: null, b: null, aRuns: false, bRuns: false, mark: null });
  document.body.replaceChildren();
  const lead: BarTool = { id: "lead", name: "Übungszeit", icon: "", value: () => "12 min", running: () => false, panel: () => ({}) };
  bar = createBar({
    label: "Werkzeuge", collapse: "Einklappen", expand: "Ausklappen", lead: { tool: lead, word: "Heute", rest: () => "12 min heute" },
    tools: [tool("a", "Stoppuhr"), tool("b", "Timer")], collapsed: () => collapsed, setCollapsed: (v) => (collapsed = v),
  });
  window.addEventListener("keydown", onWindow);
  bar.update(0);
});
afterEach(() => {
  bar.destroy();
  window.removeEventListener("keydown", onWindow);
  vi.clearAllMocks();
});

describe("tool bar", () => {
  it("at rest a slot is an icon with a name", () => {
    expect(open("a").getAttribute("aria-label")).toBe("Stoppuhr");
    expect(open("a").querySelector("svg")).not.toBeNull();
    expect($('[data-slot="a"] [data-value]').hidden).toBe(true);
    expect($('[data-slot="a"] [data-toggle]').hidden).toBe(true);
    expect($('[data-slot="lead"]').textContent).toBe("Heute12 min");
    expect($("[data-panel]").hidden).toBe(true);
  });
  it("a value brings its button, which opens no panel", () => {
    state.a = "03:20";
    bar.update(1);
    expect($('[data-slot="a"] [data-value]').textContent).toBe("03:20");
    expect(open("a").getAttribute("aria-label")).toBe("Stoppuhr, 03:20");
    expect($(".tool-bar").dataset.values).toBe("1");
    $('[data-slot="a"] [data-toggle]').click();
    expect(run).toHaveBeenCalledTimes(1);
    expect($("[data-panel]").hidden).toBe(true);
    const svg = $('[data-slot="a"] [data-toggle] svg');
    bar.update(2);
    expect($('[data-slot="a"] [data-toggle] svg')).toBe(svg); // not redrawn under a click
  });
  it("a slot may choose its button's look and carry a mark", () => {
    state.a = state.b = "0:23";
    state.mark = "live";
    bar.update(1);
    const b = $('[data-slot="b"] [data-toggle]');
    expect(b.querySelector('[data-icon="stop"]')).not.toBeNull();
    expect(b.getAttribute("aria-label")).toBe("Stopp");
    expect($('[data-slot="b"]').dataset.mark).toBe("live");
    expect($('[data-slot="a"] [data-toggle]').getAttribute("aria-label")).toBe("Stoppuhr: Start / Pause"); // without a look: play or pause
    expect($('[data-slot="a"]').hasAttribute("data-mark")).toBe(false);
    state.mark = null;
    bar.update(2);
    expect($('[data-slot="b"]').hasAttribute("data-mark")).toBe(false);
  });
  it("counts the slots that run, beside those that show a value", () => {
    state.a = "03:20";
    state.b = "01:00";
    state.aRuns = true;
    bar.update(1);
    expect($(".tool-bar").dataset.values).toBe("2");
    expect($(".tool-bar").dataset.running).toBe("1");
  });
  it("one panel at a time", () => {
    open("a").click();
    expect($("[data-panel]").hidden).toBe(false);
    expect($("[data-panel]").getAttribute("aria-label")).toBe("Stoppuhr");
    expect($("[data-in='a']")).not.toBeNull();
    open("b").click();
    expect($("[data-in='a']")).toBeNull();
    expect($("[data-in='b']")).not.toBeNull();
    expect([open("a"), open("b")].map((b) => b.getAttribute("aria-expanded"))).toEqual(["false", "true"]);
    open("b").click();
    expect($("[data-panel]").hidden).toBe(true);
    expect(open("b").getAttribute("aria-expanded")).toBe("false");
  });
  it("the panel is built once and keeps the focus while the numbers run", () => {
    open("a").click();
    const inside = $("[data-in='a']");
    inside.focus();
    for (let i = 1; i <= 60; i++) bar.update(i);
    expect(build).toHaveBeenCalledTimes(1);
    expect($("[data-now]").textContent).toBe("60");
    expect(document.activeElement).toBe(inside);
  });
  it("Esc closes and is used up; without a panel it goes on to the page", () => {
    open("a").click();
    $("[data-in='a']").focus();
    press(document.activeElement!, "Escape");
    expect($("[data-panel]").hidden).toBe(true);
    expect(onWindow).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(open("a"));
    press(document.body, "Escape");
    expect(onWindow).toHaveBeenCalledTimes(1);
  });
  it("Esc leaves the focus alone when it was not in the bar: Space belongs to the exercise", () => {
    mouse(open("a"));
    press(document.body, "Escape");
    expect($("[data-panel]").hidden).toBe(true);
    expect(document.activeElement).not.toBe(open("a"));
  });
  it("a press outside closes, one inside does not", () => {
    open("a").click();
    $("[data-in='a']").dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect($("[data-panel]").hidden).toBe(false);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect($("[data-panel]").hidden).toBe(true);
  });
  it("Space and Enter on a button stay in the bar, other keys do not", () => {
    for (const k of [" ", "Enter"]) press(open("a"), k);
    expect(onWindow).not.toHaveBeenCalled();
    press(open("a"), "1");
    expect(onWindow).toHaveBeenCalledTimes(1);
  });
  it("a mouse click lets go of the focus, the keyboard keeps it", () => {
    mouse(open("a"));
    expect(document.activeElement).not.toBe(open("a"));
    open("b").focus();
    open("b").dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    expect(document.activeElement).toBe(open("b"));
  });
  it("collapsed it shows what runs, else the rest text; its button opens it again", () => {
    open("a").click();
    $("[data-collapse]").click();
    expect(collapsed).toBe(true);
    expect($(".tool-bar").classList.contains("collapsed")).toBe(true);
    expect($("[data-panel]").hidden).toBe(true);
    const pill = $("[data-pill]");
    expect(pill.textContent).toBe("12 min heute");
    Object.assign(state, { a: "00:04", b: "04:59", aRuns: true, bRuns: true });
    bar.update(1);
    expect(pill.textContent).toBe("00:04 · 04:59");
    state.aRuns = false; // paused: not what you glance at
    bar.update(2);
    expect(pill.textContent).toBe("04:59");
    expect(pill.getAttribute("aria-expanded")).toBe("false");
    pill.click();
    expect(collapsed).toBe(false);
    expect($(".tool-bar").classList.contains("collapsed")).toBe(false);
  });
  it("collapsed, the mouse over it shows the whole bar until it leaves; a touch does not", () => {
    const el = $(".tool-bar");
    const pointer = (type: string, pointerType = "mouse") => el.dispatchEvent(new PointerEvent(type, { pointerType }));
    const peek = () => el.classList.contains("peek");
    pointer("pointerenter");
    expect(peek()).toBe(false); // open anyway
    $("[data-collapse]").click();
    expect(peek()).toBe(false); // the mouse is still there: it collapses all the same
    pointer("pointerleave");
    pointer("pointerenter", "touch");
    expect(peek()).toBe(false);
    pointer("pointerenter");
    expect(peek()).toBe(true);
    expect(collapsed).toBe(true); // only a look
    open("a").click();
    pointer("pointerleave"); // on the way to the panel above
    expect(peek()).toBe(true);
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(peek()).toBe(false);
    pointer("pointerenter");
    expect($("[data-collapse]").getAttribute("aria-label")).toBe("Ausklappen");
    $("[data-collapse]").click(); // stays open from now on
    expect(collapsed).toBe(false);
    expect($("[data-collapse]").getAttribute("aria-label")).toBe("Einklappen");
  });
  it("the pin just stuck in does not offer to come out again until the mouse has left it", () => {
    const el = $(".tool-bar"), pin = $("[data-collapse]"), svg = pin.querySelector("svg");
    pin.click();
    el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" }));
    expect(pin.hasAttribute("data-settled")).toBe(false);
    pin.click(); // stuck in, the mouse still on it
    expect(pin.hasAttribute("data-settled")).toBe(true);
    expect(pin.querySelector("svg")).toBe(svg); // the same pin throughout, so it can move between its two states
    pin.dispatchEvent(new PointerEvent("pointerleave"));
    expect(pin.hasAttribute("data-settled")).toBe(false);
  });
  it("a panel learns once that it closes, whichever way", () => {
    const ways: [string, () => void][] = [
      ["its icon again", () => open("a").click()],
      ["another slot", () => open("b").click()],
      ["Esc", () => press(document.body, "Escape")],
      ["a press outside", () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }))],
      ["collapsing", () => ($("[data-collapse]").click(), $("[data-pill]").click())],
      ["a new page", () => bar.close()],
      ["by itself", () => closeSelf()],
    ];
    for (const [name, way] of ways) {
      open("a").click();
      closed.mockClear();
      way();
      expect([name, closed.mock.calls]).toEqual([name, [["a"]]]);
      bar.close();
    }
    open("a").click();
    const late = closeSelf;
    open("b").click();
    late(); // a panel that is gone closes nothing any more
    expect(open("b").getAttribute("aria-expanded")).toBe("true");
    closed.mockClear();
    bar.destroy();
    expect(closed.mock.calls).toEqual([["b"]]);
  });
  it("the flash is taken back when it is over, or it would come again on opening the bar", () => {
    bar.flash();
    expect($(".tool-bar").classList.contains("flash")).toBe(true);
    $(".tb-row").dispatchEvent(new Event("animationend", { bubbles: true }));
    expect($(".tool-bar").classList.contains("flash")).toBe(false);
  });
  it("destroy removes the bar and its listeners", () => {
    open("a").click();
    bar.destroy();
    expect(document.querySelector(".tool-bar")).toBeNull();
    press(document.body, "Escape");
    expect(onWindow).toHaveBeenCalledTimes(1);
  });
});
