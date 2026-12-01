// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { applyTheme } from "./theme";

// moved from NoteLearner's page-basics tests
describe("theme", () => {
  it("applyTheme sets or clears data-theme on the root", () => {
    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
    applyTheme("system");
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
