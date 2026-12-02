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
  it("every rule of the Vibrato stylesheet is scoped to [data-tool=vibrato]", () => {
    const unscoped = rules(readFileSync("src/tools/vibrato/styles.css", "utf8")).flatMap(selectorsOf).filter((s) => !s.startsWith('[data-tool="vibrato"]'));
    expect(unscoped).toEqual([]);
  });

  it("the measuring layer's stage, toolbar and status rules do not restyle Notes (its card prompt is .stage .big)", () => {
    const css = readFileSync("src/shared/styles.css", "utf8");
    const section = rules(css.slice(css.indexOf("/* measuring layer"))).flatMap(selectorsOf);
    expect(section.length).toBeGreaterThan(10);
    expect(section.filter((s) => /^(\.stage |\.head-row |\.st\b|\.meter-row a)/.test(s))).toEqual([]);
  });
});

// building blocks any page may use: defined once in shared, never inside a tool's stylesheet
const GENERAL = ["td.num", "th.num", ".foot", ".details", ".details-body", ".grid-wrap", ".pips", ".chips", ".tools.three", ".tools.list", ".tool h3", ".tool .step"];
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
