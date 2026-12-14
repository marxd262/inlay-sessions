// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { faviconHref, logoMark } from "../shell/logo";
import { renderFretboard } from "./fretboard";
import { GUITAR_6_STD } from "./instrument";
import { mountPearlDefs, nacreValues, PEARL, PEARL_DEEP } from "./pearl";

afterEach(() => (document.body.innerHTML = ""));

/** Every colour matrix must have 20 values: a browser drops a wrong one and shows the raw noise instead. */
const matrices = (svg: string) => [...svg.matchAll(/<feColorMatrix[^>]*values="([^"]+)"/g)].map((m) => m[1].trim().split(/\s+/).length);

describe("mother of pearl (option B of the pearl study)", () => {
  it("one hidden set of pearl paints for the page: light nacre for dark designs, a deeper one that reads on white", () => {
    const remove = mountPearlDefs();
    mountPearlDefs(); // a second boot or tool does not add a second set
    const sets = document.querySelectorAll("svg[data-pearl-defs]");
    expect(sets).toHaveLength(1);
    expect(sets[0].getAttribute("aria-hidden")).toBe("true");
    for (const id of [PEARL, PEARL_DEEP]) expect(sets[0].querySelector(`pattern#${id} rect[filter]`)).not.toBeNull();
    expect(matrices(sets[0].outerHTML).every((n) => n === 20)).toBe(true);
    remove();
    expect(document.querySelector("svg[data-pearl-defs]")).toBeNull();
  });

  it("the buttons' pearl is an image of the same nacre (a pattern cannot fill an HTML button), set as --pearl-img", () => {
    const remove = mountPearlDefs();
    const img = document.documentElement.style.getPropertyValue("--pearl-img");
    expect(img).toMatch(/^url\("data:image\/svg\+xml,/);
    const svg = decodeURIComponent(img.slice(5, -2));
    expect(svg).toContain("<feTurbulence");
    expect(matrices(svg).every((n) => n === 20)).toBe(true);
    remove();
    expect(document.documentElement.style.getPropertyValue("--pearl-img")).toBe("");
  });

  it("buttons: pearl in the dark design; black with a fine pearl rim and pearl lettering in the light one", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/^\.primary, \.inseg button\[aria-pressed="true"\] \{ background: var\(--pearl-btn\); background-clip: var\(--pearl-btn-clip\); color: var\(--pearl-btn-text\);/m);
    const block = (i: number) => css.split("--pearl-btn:")[i];
    expect(block(1)).toMatch(/^ var\(--pearl-img, [^;]+\) center \/ cover;/); // dark: a pearl surface
    for (const i of [2, 3]) expect(block(i)).toMatch(/--pearl-btn-clip: padding-box, border-box;[\s\S]*--pearl-btn-text: #e6e3ec;/); // light: black, rim
    expect(css).not.toMatch(/clip: text/); // Firefox fills a <button> with it: the label would be gone
  });

  it("the pastel is the \"stronger\" step of the A/B (2026-12-02): pink, mint and blue show beside the name at 24 px", () => {
    expect(nacreValues()).toBe("0.5 0 0 0 0.64  0 0.44 0 0 0.67  0 0 0.5 0 0.65  0 0 0 0 1");
    expect(nacreValues(true)).toBe("0.55 0 0 0 0.38  0 0.55 0 0 0.42  0 0 0.55 0 0.44  0 0 0 0 1");
  });

  it("the Inlay Sessions mark is a pearl inlay disc with a fine rim; the tab icon carries its own pearl", () => {
    const mark = logoMark(24);
    expect(mark).toContain('class="logo-mark"');
    expect(mark).toMatch(/<circle[^>]*fill="currentColor"/); // painted pearl by the stylesheet
    expect(mark).toContain('class="rim"');
    const icon = decodeURIComponent(faviconHref());
    expect(icon).toContain("<feTurbulence");
    expect(icon).not.toContain("currentColor"); // a tab icon has no page around it to colour it
    expect(matrices(icon).every((n) => n === 20)).toBe(true);
  });

  it("the fretboard's inlays are pearl, no longer a beige gradient", () => {
    const svg = renderFretboard(GUITAR_6_STD);
    expect(svg.querySelector("radialGradient#nl-pearl")).toBeNull();
    expect(svg.querySelector("pattern#nl-pearl feTurbulence, pattern#nl-pearl rect[filter]")).not.toBeNull();
    expect([...svg.querySelectorAll("circle.inlay")].every((c) => c.getAttribute("fill") === "url(#nl-pearl)")).toBe(true);
    expect(matrices(svg.outerHTML).every((n) => n === 20)).toBe(true);
  });

  it("the stylesheet paints the logos pearl; on the start page's tiles they stay grey until the tile is hovered", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/\.logo-mark\[stroke="currentColor"\] \{ stroke: var\(--pearl\); \}/);
    expect(css).toMatch(/\.logo-mark \[fill="currentColor"\] \{ fill: var\(--pearl\); \}/);
    // every tile's icon (the start page's tool logos, the modes of Notes and Vibrato): grey, pearl on hover; the
    // highlighted tile's icon always pearl; the arrow (inside .tool-go) is no icon of the tile
    expect(css).toMatch(/\.tool-head > svg\[stroke="currentColor"\] \{ stroke: currentColor; \}/);
    expect(css).toMatch(/\.tool:hover \.tool-head > svg\[stroke="currentColor"\], \.tool-lead \.tool-head > svg\[stroke="currentColor"\] \{ stroke: var\(--pearl\); \}/);
    expect(css).not.toMatch(/\.tool-lead \.tool-head svg \{ color: var\(--accent\)/);
    expect(css.match(/--pearl: url\(#inlay-pearl(-deep)?\)/g)!.length).toBeGreaterThanOrEqual(3); // dark, light, light by system
  });
});
