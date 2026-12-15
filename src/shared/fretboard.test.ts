// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderFretboard } from "./fretboard";
import { GUITAR_6_STD } from "./instrument";

describe("fretboard tags", () => {
  it("writes a tag on its mark and marks the circle", () => {
    const svg = renderFretboard(GUITAR_6_STD, { marks: [{ string: 0, fret: 3, kind: "heat", tag: "G", hot: true }] });
    const c = svg.querySelector("circle.mark")!;
    expect(c.classList.contains("tagged")).toBe(true);
    expect(c.classList.contains("hot")).toBe(true);
    const t = svg.querySelector("text.mark-tag")!;
    expect(t.textContent).toBe("G");
    expect(t.getAttribute("x")).toBe(c.getAttribute("cx"));
  });
  it("no tag, no text", () => {
    expect(renderFretboard(GUITAR_6_STD, { marks: [{ string: 0, fret: 3, kind: "heat" }] }).querySelector("text.mark-tag")).toBeNull();
  });
});
