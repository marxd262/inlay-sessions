// A minimal tool for the shell's own tests: two pages, a small state, one row store, one legacy import.
import type { Tool } from "../types";

export type TestState = { n: number; rows: number[] };

export function testTool(): Tool<TestState> {
  let saved = 0; // rows already written
  const page = (name: string) => (root: HTMLElement) => {
    root.innerHTML = `<p data-page="${name}">${name}</p>`;
  };
  return {
    id: "test",
    text: () => ({ name: "Test Tool", blurb: "for shell tests", areas: { b: "Bee", other: "Other" } }),
    icon: "<svg></svg>",
    routes: { "": page("start"), b: page("b"), "b/c": page("b/c") },
    area: (route) => (route.startsWith("b") ? "b" : "other"),
    data: {
      defaults: () => ({ n: 0, rows: [] }),
      normalize: (raw) => {
        const o = raw as Partial<TestState> | null;
        if (!o || typeof o !== "object") return { error: "not an object" };
        return { n: typeof o.n === "number" ? o.n : 0, rows: Array.isArray(o.rows) ? o.rows.filter((x) => typeof x === "number") : [] };
      },
      serialize: (s) => ({ n: s.n, rows: s.rows }),
      growth: (s, from) => s.rows.filter((ts) => ts >= from).length * 10,
      idb: {
        stores: [{ name: "rows", indexes: ["ts"] }],
        kv: (s) => ({ n: s.n }),
        load: (kv, rows) => {
          if (kv.n === undefined) return null;
          const state = { n: kv.n as number, rows: (rows.rows ?? []).map((r) => r.ts as number) };
          saved = state.rows.length;
          return state;
        },
        write: (s, w) => {
          for (const ts of s.rows.slice(saved)) w.add("rows", { ts });
          const wrote = s.rows.length > saved;
          saved = s.rows.length;
          return wrote;
        },
        forget: () => void (saved = 0),
      },
    },
    summary: (s) => `${s.n} done`,
    legacy: [
      {
        id: "old-test",
        read: async ({ ls }) => {
          const raw = ls.getItem("old-test");
          if (raw === null) return null;
          try {
            const o = JSON.parse(raw);
            return { state: { n: o.n, rows: o.rows ?? [] }, shared: {} };
          } catch {
            return { error: "old-test is not JSON" };
          }
        },
        fromExport: (json) => {
          const o = json as { oldTest?: { n: number } } | null;
          return o?.oldTest ? { state: { n: o.oldTest.n, rows: [] }, shared: {} } : null;
        },
      },
    ],
  };
}
