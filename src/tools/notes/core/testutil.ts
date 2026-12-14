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
  // cards at rest: plucks and answers of a test would otherwise fall into the moment a card still turns over
  if (!over.state) state.settings.cardMotion = "off";
  return { state, shared: defaultShared(), save: () => true, ...over };
}

/** Stands in for Element.animate: records the moves; like a browser, onfinish comes a task after finish(). */
export function fakeMotion() {
  type Move = { el: Element; frames: Keyframe[]; ms: number; done: boolean; finish(): void; onfinish: (() => void) | null };
  const moves: Move[] = [];
  const real = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, frames: unknown, o: unknown) {
    const m: Move = {
      el: this, frames: frames as Keyframe[], ms: (o as { duration: number }).duration, done: false, onfinish: null,
      finish() {
        if (m.done) return;
        m.done = true;
        setTimeout(() => m.onfinish?.(), 0);
      },
    };
    moves.push(m);
    return m as unknown as Animation;
  } as typeof real;
  return {
    moves,
    /** Moves of a whole card, without the pulse or shake after an answer. */
    cards: () => moves.filter((m) => /rotateY/.test(JSON.stringify(m.frames))),
    async finishAll() {
      for (const m of moves) m.finish();
      await new Promise((r) => setTimeout(r, 1));
    },
    restore: () => void (Element.prototype.animate = real),
  };
}
