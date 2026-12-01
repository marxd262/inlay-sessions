import { vi } from "vitest";
import { testTool } from "./test-tool";
import type { ShellCtx, Tool, Whole } from "../types";
import { defaultWhole } from "../whole";

/** A shell page context over `whole` with spies for save, replace, notice and onLocale. */
export function shellCtx(tools: Tool[] = [testTool()], whole: Whole = defaultWhole(tools), over: Partial<ShellCtx> = {}) {
  let w = whole;
  const ctx = {
    get whole() { return w; },
    tools,
    save: vi.fn(() => true),
    replace: vi.fn(async (next: Whole) => ((w = next), true)),
    notice: vi.fn(),
    onLocale: vi.fn(),
    storage: "localStorage" as const,
    stats: vi.fn(async () => null),
    ...over,
  };
  return ctx satisfies ShellCtx;
}
