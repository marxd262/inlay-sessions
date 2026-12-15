import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Every build bundles every stylesheet of its tools, so a rule only one tool needs must not reach another tool's pages.
// The shell marks the page's tool on #app (data-tool, boot.ts); tool rules are scoped to it.
const rules = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith(":root") && !l.startsWith("}"));
const selectorsOf = (rule: string) => {
  const inner = rule.startsWith("@media") ? rule.slice(rule.indexOf("{") + 1) : rule;
  return inner.slice(0, inner.indexOf("{")).split(",").map((s) => s.trim());
};

describe("tool styles stay on their tool's pages", () => {
  it("Vibrato's 'up next' panel styles stay on Vibrato (Notes' start-page tabs use .stand-meta .name too)", () => {
    const shared = rules(readFileSync("src/shared/styles.css", "utf8")).flatMap(selectorsOf);
    expect(shared.filter((s) => /^\.stand-(meta \.(name|kicker)|goal)\b/.test(s))).toEqual([]);
  });
  it("every rule of the Vibrato stylesheet is scoped to [data-tool=vibrato]", () => {
    const unscoped = rules(readFileSync("src/tools/vibrato/styles.css", "utf8")).flatMap(selectorsOf).filter((s) => !s.startsWith('[data-tool="vibrato"]'));
    expect(unscoped).toEqual([]);
  });

  it("the measuring layer's stage, toolbar and status rules do not restyle Notes (its card prompt is .stage .big)", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    const from = css.indexOf("/* measuring layer");
    const section = rules(css.slice(from, css.indexOf("\n/*", from + 1))).flatMap(selectorsOf);
    expect(section.length).toBeGreaterThan(10);
    expect(section.filter((s) => /^(\.stage |\.head-row |\.st\b|\.meter-row a)/.test(s))).toEqual([]);
  });
});

// building blocks any page may use: defined once in shared, never inside a tool's stylesheet
const GENERAL = ["td.num", "th.num", ".foot", ".details", ".details-body", ".grid-wrap", ".pips", ".chips", ".tools.three", ".tools.list", ".tools.five", ".tool h3", ".tool .step",
  ".st", ".heard", ".head-spacer", ".tool-lead", ".tool-quiet", ".stepper", ".quick-pop", ".field"];
const starts = (sels: string[], g: string) => sels.some((s) => s === g || s.startsWith(`${g} `) || s.startsWith(`${g}:`) || s.startsWith(`${g}.`) || s.startsWith(`${g}[`) || s.startsWith(`${g} >`));

describe("general building blocks live in shared", () => {
  const vib = rules(readFileSync("src/tools/vibrato/styles.css", "utf8")).flatMap(selectorsOf).map((s) => s.replace('[data-tool="vibrato"] ', ""));
  const shared = rules(readFileSync("src/shared/styles.css", "utf8")).flatMap(selectorsOf);
  it.each(GENERAL)("%s", (g) => {
    expect(starts(vib, g)).toBe(false);
    expect(starts(shared, g)).toBe(true);
  });

  it("every rule of the Vibrato stylesheet styles something Vibrato renders (no leftovers of its old pages)", () => {
    const markup = Object.values(import.meta.glob("/src/tools/vibrato/**/*.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>).join("\n");
    const anchor = (s: string) => /\.([a-z][a-z0-9-]*)/.exec(s)?.[1];
    const word = (w: string) => new RegExp(`["'\\s\`]${w}["'\\s\`]`).test(markup);
    // a class built in a template ("mode-${r}") counts when its prefix is built and its suffix is a value there
    const built = (c: string) => c.includes("-") && markup.includes(`${c.slice(0, c.indexOf("-") + 1)}\${`) && word(c.slice(c.indexOf("-") + 1));
    const dead = vib.map(anchor).filter((c): c is string => !!c && !word(c) && !built(c));
    expect([...new Set(dead)]).toEqual([]);
  });
});

describe("one of each", () => {
  const all = ["src/shared/styles.css", "src/tools/vibrato/styles.css"].map((f) => readFileSync(f, "utf8")).join("\n");
  it("one heard note, one spacer, one lead and one quiet card: no tool's own copies", () => {
    expect(all).not.toMatch(/\.mini-tuner|\.tuner|\.head-row \.spacer|\.mode-karten|\.mode-uebungen \{|\.mode-fortschritt/);
  });
  it("area colours come from --tool-<area> (as the shell's practice view uses them), not from a class per area", () => {
    expect(all).not.toMatch(/\.tool-(karten|drill|weak|uebungen|frei|other) \{/);
  });
});

// Inlay Notes keeps its own pieces in its stylesheet, scoped like Vibrato's; its general controls stay in shared
const NOTES_ONLY = [".stand-tab", ".seq", ".labels-toggle", ".outlooks", ".outlook", ".st-done", ".st-cur", ".st-next", ".zone-table", ".zone-cell",
  ".piece-steps", ".piece-chips", ".autobar", ".only-kb", ".correct-hint", ".kind-count", ".guitar-msg", ".beat-off", ".settings-for"];
const NOTES_GENERAL = [".popup", ".chart", ".multi", ".inseg", ".chip", ".settings-pop", ".settings-wrap"];

describe("Inlay Notes' stylesheet", () => {
  const notes = () => rules(readFileSync("src/tools/notes/styles.css", "utf8")).filter((r) => !r.startsWith("@keyframes")).flatMap(selectorsOf);
  const shared = rules(readFileSync("src/shared/styles.css", "utf8")).flatMap(selectorsOf);
  it("every rule is scoped to [data-tool=notes]", () => {
    expect(notes().filter((s) => !s.startsWith('[data-tool="notes"]'))).toEqual([]);
  });
  it.each(NOTES_ONLY)("%s lives in the Notes stylesheet, not in shared", (c) => {
    expect(starts(shared, c)).toBe(false);
    expect(starts(notes().map((s) => s.replace('[data-tool="notes"] ', "")), c)).toBe(true);
  });
  it.each(NOTES_GENERAL)("%s stays a building block in shared", (c) => {
    expect(starts(shared, c)).toBe(true);
  });
});

describe("a tile's footer", () => {
  it("keeps its two parts apart: the facts left, the progress right", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/^\.tool-meta \{[^}]*display: flex; justify-content: space-between;/m);
  });
});

describe("page titles", () => {
  it("every page title has the size of the tool names on their start pages (a sub page is not louder than its tool)", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/^h1 \{ font-size: var\(--fs-l\);/m);
  });
});

describe("a tool's practice panel", () => {
  it("is a narrow week of real bars like the start page's, not seven small squares across the page", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/^\[data-practice\] \{ max-width: 560px; \}/m);
    expect(css).not.toMatch(/\[data-practice\] \.days \{ height: 72px/);
  });
});

describe("a phone's width", () => {
  it("what stands side by side on a desk goes under each other, so no page scrolls sideways", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    const phone = css.split("\n").filter((l) => l.startsWith("@media (max-width: 640px)")).join("\n");
    for (const c of [".stats-row", ".facts", ".log-row"]) expect(phone).toContain(`${c} { grid-template-columns:`);
    expect(phone).toMatch(/\.lede-row \{ flex-wrap: wrap/);
    expect(css).toMatch(/^\.day \{[^}]*min-width: 0/m); // 30 days: a bar may be narrower than its number
  });
});

describe("the start page", () => {
  it("the general cards are the quietest part: no surface of their own, only a hairline; on wide screens they sit on the tiles' columns", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    const card = /^\.general-links a \{([^}]*)\}/m.exec(css)![1];
    expect(card).not.toMatch(/(^|;)\s*background(-color)?:/); // a hover may tint it, the card itself has no surface
    expect(card).toMatch(/border: 1px solid var\(--line\)/);
    expect(css).toMatch(/\.home-tiles > \.general-tile \{ display: grid; grid-template-columns: subgrid;/);
  });
  it("the practice calendar leads: wider than the week next to it; half a year of small cells", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    expect(css).toMatch(/\.home-overview \{[^}]*grid-template-columns: minmax\(0, 2fr\) minmax\(0, 3fr\)/);
    expect(css).toMatch(/\.year-months, \.year \{[^}]*repeat\(26, minmax\(8px, 16px\)\)/);
    // a name over the last week runs to the left, inside the calendar, instead of being cut at its right edge
    expect(css).toMatch(/\.year-months span\[style="grid-column:26"\] \{ justify-self: end; \}/);
  });
});

describe("Inlay Metronome's stylesheet", () => {
  it("the mode's fields are all the same width: equal columns, the number fills a stepper, sliders run the full width", () => {
    const css = readFileSync("src/tools/metronome/styles.css", "utf8");
    expect(css).toMatch(/\.met-fields \{[^}]*display: grid; grid-template-columns: repeat\(auto-fill, minmax\(288px, 1fr\)\)/);
    expect(css).toMatch(/\.met-fields \.stepper > input\[type="number"\] \{ flex: 1 1 72px;/);
    expect(css).toMatch(/\.met-fields \.field > input\[type="range"\] \{ max-width: none; \}/);
  });
  it("wide screens: the settings on the left, the tempo with start/stop on the right, half the width each", () => {
    const css = readFileSync("src/tools/metronome/styles.css", "utf8");
    expect(css).toMatch(/@media \(min-width: 1000px\) \{ \[data-tool="metronome"\] \{ display: grid; grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\); grid-auto-flow: row dense;/);
    expect(css).toMatch(/> \.met-stage \{ grid-column: 2;/);
    expect(css).toMatch(/> \.met-fields \{ grid-column: 1;/);
    expect(css).not.toMatch(/grid-row: 5/); // no row numbers: the fields find the row next to the tempo themselves
  });
  it("in the grid the beat is a square, its subdivisions a little smaller, centred on it", () => {
    const css = readFileSync("src/tools/metronome/styles.css", "utf8");
    expect(css).toMatch(/\.met-beat \{[^}]*align-items: center/);
    expect(css).toMatch(/\.met-slot \{[^}]*width: 24px; height: 24px;/);
    expect(css).toMatch(/\.met-slot:first-child \{ width: 32px; height: 32px; \}/);
  });
  it("the fields of a mode line up at the top: titles and inputs on one height, a slider hangs below its own", () => {
    const css = readFileSync("src/tools/metronome/styles.css", "utf8");
    expect(css).toMatch(/\.met-fields \{[^}]*align-items: flex-start/);
  });
  it("every rule is scoped to [data-tool=metronome]", () => {
    const sels = rules(readFileSync("src/tools/metronome/styles.css", "utf8")).filter((r) => !r.startsWith("@keyframes")).flatMap(selectorsOf);
    expect(sels.filter((s) => !s.startsWith('[data-tool="metronome"]'))).toEqual([]);
  });
});

describe("Timing Coach styles", () => {
  it("quiet covers every running time of the bar, the collapsed pill's too", () => {
    const sels = rules(readFileSync("src/shared/styles.css", "utf8")).filter((r) => r.startsWith(".tool-bar[data-quiet]")).flatMap(selectorsOf).join(" ");
    for (const part of [".tb-value", ".tb-big", ".tb-pill span"]) expect(sels).toContain(part);
  });

  it("every rule is scoped to [data-tool=timing]", () => {
    const sels = rules(readFileSync("src/tools/timing/styles.css", "utf8")).filter((r) => !r.startsWith("@keyframes")).flatMap(selectorsOf);
    expect(sels.filter((s) => !s.startsWith('[data-tool="timing"]'))).toEqual([]);
  });
});
