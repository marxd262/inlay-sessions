import { defaultShared } from "../../../shell/whole";
import type { App } from "../app";
import { type AppState, defaultState } from "./store";

/** Deterministic PRNG (mulberry32) for tests. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A Notes page context for tests: the given Notes state, fresh shared settings and practice time, and `over`. */
export function notesApp(state: AppState = defaultState(), over: Partial<App> = {}): App {
  return { state, shared: defaultShared(), save: () => true, ...over };
}
