// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import type { Frame } from "../../../shared/measure/tracker";
import { handStrokes, strokeDetector } from "./strokes";

const frame = (t: number, rmsS: number): Frame => ({ t, hz: 0, clarity: 0, rms: rmsS, rmsS });

describe("guitar strokes", () => {
  it("a rise over the threshold is a stroke at its frame time minus the latency", () => {
    const got: number[] = [];
    const push = strokeDetector({ thr: 0.01, latencySec: 0.03, onStroke: (ms) => got.push(ms) });
    push(frame(1.99, 0.001));
    push(frame(2.0, 0.05));
    expect(got).toHaveLength(1);
    expect(got[0]).toBeCloseTo(1970, 6);
  });

  it("a ringing string is one stroke until it falls and rises again", () => {
    const got: number[] = [];
    const push = strokeDetector({ thr: 0.01, latencySec: 0, onStroke: (ms) => got.push(ms) });
    [0.001, 0.05, 0.045, 0.04, 0.03, 0.005, 0.04].forEach((r, i) => push(frame(i / 100, r)));
    expect(got.map(Math.round)).toEqual([10, 60]);
  });
});

describe("mouse and key strokes", () => {
  let off: (() => void) | undefined;
  afterEach(() => off?.());
  const page = () => {
    const root = document.createElement("div");
    root.innerHTML = `<div class="head"><span data-in-head>x</span></div><p data-text>text</p><button type="button">b</button>`;
    document.body.replaceChildren(root);
    return root;
  };

  it("mouse: a click on the page counts, on a control, in the head or with another button it does not", () => {
    const root = page(), got: number[] = [];
    off = handStrokes(root, "mouse", (ms) => got.push(ms));
    const down = (el: Element, button = 0) => {
      const e = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button });
      el.dispatchEvent(e);
      return e;
    };
    expect(down(root.querySelector("[data-text]")!).defaultPrevented).toBe(true);
    down(root.querySelector("button")!);
    down(root.querySelector("[data-in-head]")!);
    down(root.querySelector("[data-text]")!, 2);
    expect(got).toHaveLength(1);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(got).toHaveLength(1);
    const margin = document.createElement("div"), bar = document.createElement("div");
    bar.className = "tool-bar";
    bar.innerHTML = "<span>12:00</span>";
    document.body.append(margin, bar);
    down(margin); // anywhere on the page, beside the app too
    down(bar.firstElementChild!); // but not on the tool bar
    expect(got).toHaveLength(2);
  });

  it("keys: letters count once; Space, repeats and Ctrl+R do not", () => {
    const root = page(), got: number[] = [];
    off = handStrokes(root, "keys", (ms) => got.push(ms));
    const key = (o: KeyboardEventInit) => window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...o }));
    key({ key: "a" });
    key({ key: "ä" });
    key({ key: " " });
    key({ key: "a", repeat: true });
    key({ key: "r", ctrlKey: true });
    key({ key: "1" });
    expect(got).toHaveLength(2);
    root.querySelector("[data-text]")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 }));
    expect(got).toHaveLength(2);
  });

  it("off() stops counting", () => {
    const root = page(), got: number[] = [];
    off = handStrokes(root, "keys", (ms) => got.push(ms));
    off();
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    expect(got).toHaveLength(0);
  });
});
