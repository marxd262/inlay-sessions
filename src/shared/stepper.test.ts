// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { quickListOpen, stepper } from "./stepper";

afterEach(() => (document.body.innerHTML = ""));

function mount(o: Partial<Parameters<typeof stepper>[0]> = {}) {
  const changes: number[] = [];
  const s = stepper({ id: "bpm", label: "BPM", value: 120, clamp: (v) => Math.min(400, Math.max(20, Math.round(v))), steps: [1, 5], quick: [60, 120, 180], quickLabel: "Common values", onChange: (v) => changes.push(v), ...o });
  document.body.append(s.el);
  const $ = <E extends HTMLElement>(sel: string) => s.el.querySelector<E>(sel)!;
  return { s, changes, $ };
}

describe("the stepper", () => {
  it("one joined control: −5, −, the value, the quick list, +, +5; the label names the input", () => {
    const { s, $ } = mount();
    expect([...s.el.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["−5", "−", "▾", "+", "+5"]);
    expect($<HTMLInputElement>("input[type=number]").value).toBe("120");
    expect(s.el.querySelector(`label[for="${$("input").id}"]`)!.textContent).toBe("BPM");
  });

  it("steps and typing go through the clamp and report the value", () => {
    const { changes, $ } = mount();
    $<HTMLButtonElement>('[data-step="5"]').click();
    $<HTMLButtonElement>('[data-step="-1"]').click();
    const input = $<HTMLInputElement>("input[type=number]");
    input.value = "999";
    input.dispatchEvent(new Event("change"));
    expect(changes).toEqual([125, 124, 400]);
    expect(input.value).toBe("400");
  });

  it("the quick list offers the common values plus the current one, sorted; choosing one sets it", () => {
    const { s, changes, $ } = mount({ value: 97 });
    $<HTMLButtonElement>("[data-quick]").click();
    const items = [...document.querySelectorAll<HTMLButtonElement>("[data-quick-value]")];
    expect(items.map((b) => b.textContent)).toEqual(["60", "97", "120", "180"]);
    expect(document.querySelector("[data-quick-pop]")!.getAttribute("aria-label")).toBe("Common values");
    items[2].click();
    expect(changes).toEqual([120]);
    expect(document.querySelector("[data-quick-pop]")).toBeNull();
    s.set(80);
    expect($<HTMLInputElement>("input[type=number]").value).toBe("80");
  });

  it("Escape closes the quick list; a range slider follows the value", () => {
    const { changes, $ } = mount({ range: { min: 20, max: 400 } });
    $<HTMLButtonElement>("[data-quick]").click();
    document.querySelector("[data-quick-pop]")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("[data-quick-pop]")).toBeNull();
    const range = $<HTMLInputElement>("input[type=range]");
    range.value = "150";
    range.dispatchEvent(new Event("input"));
    expect(changes).toEqual([150]);
    expect($<HTMLInputElement>("input[type=number]").value).toBe("150");
  });

  it("a quick list left behind (tabbed away, page left) no longer counts as open, so the page's keys work again", () => {
    const { s, $ } = mount();
    const outside = document.createElement("button");
    document.body.append(outside);
    $<HTMLButtonElement>("[data-quick]").click();
    expect(quickListOpen()).toBe(true);
    document.querySelector("[data-quick-pop]")!.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
    expect(document.querySelector("[data-quick-pop]")).toBeNull();
    expect(quickListOpen()).toBe(false);
    $<HTMLButtonElement>("[data-quick]").click();
    s.el.remove(); // the page was left with the list open
    expect(quickListOpen()).toBe(false);
  });

  it("an extra button (tap) sits inside the group", () => {
    const tap = vi.fn();
    const { $ } = mount({ extra: { label: "Tap", title: "tap in time", onClick: tap } });
    $<HTMLButtonElement>("[data-extra]").click();
    expect(tap).toHaveBeenCalled();
  });
});
