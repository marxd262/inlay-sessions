import { describe, expect, it } from "vitest";
import { resolve } from "./router";
import { testTool } from "./testing/test-tool";

const tools = [testTool()];

describe("router", () => {
  it("resolves the shell pages", () => {
    expect(resolve("#/", tools, false)).toEqual({ kind: "shell", route: "home", area: "shell" });
    expect(resolve("#/zeit", tools, false)).toEqual({ kind: "shell", route: "zeit", area: "shell" });
    expect(resolve("#/daten", tools, false)).toEqual({ kind: "shell", route: "daten", area: "shell" });
    expect(resolve("#/log", tools, false)).toEqual({ kind: "shell", route: "log", area: "shell" });
    expect(resolve("#/gitarre", tools, false)).toEqual({ kind: "shell", route: "gitarre", area: "shell" });
    expect(resolve("#/gitarre", tools, true)).toEqual({ kind: "shell", route: "gitarre", area: "shell" });
  });

  it("resolves a tool's start and its routes, with the practice area prefixed by the tool id", () => {
    const start = resolve("#/test", tools, false);
    expect(start).toMatchObject({ kind: "tool", area: "test.other" });
    expect(start.kind === "tool" && start.page).toBe(tools[0].routes[""]);
    const b = resolve("#/test/b", tools, false);
    expect(b).toMatchObject({ kind: "tool", area: "test.b" });
    expect(b.kind === "tool" && b.page).toBe(tools[0].routes.b);
  });

  it("matches routes that contain a slash", () => {
    const r = resolve("#/test/b/c", tools, false);
    expect(r.kind === "tool" && r.page).toBe(tools[0].routes["b/c"]);
  });

  it("passes the rest after a known route as arg", () => {
    expect(resolve("#/test/b/wrist_pivot", tools, false)).toMatchObject({ kind: "tool", arg: "wrist_pivot", area: "test.b" });
  });

  it("sends unknown routes home", () => {
    for (const h of ["", "#", "#/nope", "#/constructor", "#/test/x", "#/test/", "#/test/constructor"]) expect(resolve(h, tools, false)).toEqual({ kind: "redirect", to: "#/" });
  });

  it("standalone: opening without a route starts the tool; the start page (settings) and the rest stay reachable", () => {
    expect(resolve("", tools, true)).toEqual({ kind: "redirect", to: "#/test" });
    expect(resolve("#/", tools, true)).toEqual({ kind: "shell", route: "home", area: "shell" });
    expect(resolve("#/nope", tools, true)).toEqual({ kind: "redirect", to: "#/" });
    expect(resolve("#/zeit", tools, true)).toMatchObject({ kind: "shell", route: "zeit" });
    expect(resolve("#/daten", tools, true)).toMatchObject({ kind: "shell", route: "daten" });
  });
});
