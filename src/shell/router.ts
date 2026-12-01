import type { Page, Tool } from "./types";

export type ShellRoute = "home" | "zeit" | "log" | "gitarre" | "daten";
export type Resolved =
  | { kind: "shell"; route: ShellRoute; area: "shell" }
  | { kind: "tool"; tool: Tool; page: Page; arg?: string; area: string }
  | { kind: "redirect"; to: string };

const SHELL: Record<string, ShellRoute> = { "": "home", zeit: "zeit", log: "log", gitarre: "gitarre", daten: "daten" };

/** "#/…" → what to render. standalone: one tool; opening without a route goes straight to it. */
export function resolve(hash: string, tools: Tool[], standalone: boolean): Resolved {
  const home: Resolved = { kind: "redirect", to: "#/" };
  // standalone: opening the file (no route yet) starts the one tool; "#/" stays the start page with the settings
  if ((hash === "" || hash === "#") && standalone) return { kind: "redirect", to: `#/${tools[0].id}` };
  if (!hash.startsWith("#/")) return home;
  const path = hash.slice(2);
  if (Object.hasOwn(SHELL, path)) return { kind: "shell", route: SHELL[path], area: "shell" };

  const slash = path.indexOf("/");
  const tool = tools.find((t) => t.id === (slash < 0 ? path : path.slice(0, slash)));
  if (!tool) return home;
  const rest = slash < 0 ? "" : path.slice(slash + 1);
  const at = (route: string, arg?: string): Resolved => ({ kind: "tool", tool, page: tool.routes[route], area: `${tool.id}.${tool.area(route)}`, ...(arg !== undefined && { arg }) });
  if (slash >= 0 && rest === "") return home; // "#/test/" is no route
  if (Object.hasOwn(tool.routes, rest)) return at(rest);
  // the longest known route in front of the rest takes it as arg, e.g. "uebungen/wrist_pivot"
  for (let i = rest.lastIndexOf("/"); i > 0; i = rest.lastIndexOf("/", i - 1)) {
    const route = rest.slice(0, i);
    if (Object.hasOwn(tool.routes, route)) return at(route, rest.slice(i + 1));
  }
  return home;
}
