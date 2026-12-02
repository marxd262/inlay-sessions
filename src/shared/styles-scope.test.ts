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
