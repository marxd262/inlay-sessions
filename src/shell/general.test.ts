// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { dataPage } from "./data-page";
import { generalHead } from "./general";
import { setLocale } from "./i18n";
import { logPage } from "./log-page";
import { practicePage } from "./practice-page";
import { shellCtx } from "./testing/shell-ctx";

afterEach(() => setLocale("de", "en"));
const tabs = (root: ParentNode) => [...root.querySelectorAll<HTMLAnchorElement>("[data-tabs] a")];

describe("Allgemein", () => {
  it("every page shows the same four tabs, exactly one current", () => {
    for (const [page, href] of [[practicePage, "#/zeit"], [logPage, "#/log"], [dataPage, "#/daten"]] as const) {
      const root = document.createElement("div");
      page(root, shellCtx());
      expect(tabs(root).map((a) => a.getAttribute("href"))).toEqual(["#/zeit", "#/log", "#/gitarre", "#/daten"]);
      expect(root.querySelectorAll("[data-tabs] [aria-current='page']")).toHaveLength(1);
      expect(root.querySelector("[aria-current='page']")!.getAttribute("href")).toBe(href);
      expect(root.querySelector("h1")!.textContent).toBe("Allgemein");
      expect(root.querySelector("a.back")!.getAttribute("href")).toBe("#/");
    }
    const g = document.createElement("div");
    g.innerHTML = generalHead("gitarre");
    expect(g.querySelector("[aria-current='page']")!.getAttribute("href")).toBe("#/gitarre");
  });

  it("tabs follow the language", () => {
    setLocale("en", "en");
    const g = document.createElement("div");
    g.innerHTML = generalHead("zeit");
    expect(tabs(g).map((a) => a.textContent)).toEqual(["Practice time", "Log", "Guitar", "Data"]);
    expect(g.querySelector("h1")!.textContent).toBe("General");
  });
});
