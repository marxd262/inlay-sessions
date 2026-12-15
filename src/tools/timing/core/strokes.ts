// Strokes, the moments the player hits: from the guitar's frames, or from the mouse or the keys.
import { isOnset } from "../../../shared/measure/timing";
import type { Frame } from "../../../shared/measure/tracker";

/** Guitar: frames in, stroke times out, as ms on the input's AudioContext clock with the latency taken off. */
export function strokeDetector(o: { thr: number; latencySec: number; onStroke(ms: number): void }): (f: Frame) => void {
  let prev = 0;
  return (f) => {
    // the rule the delay was measured with, so the saved latency fits
    if (isOnset(prev, f.rmsS, o.thr)) o.onStroke((f.t - o.latencySec) * 1000);
    prev = f.rmsS;
  };
}

const NOT_A_STROKE = "button, a, input, select, label, summary, .head, .tool-bar";
const LETTER = /^[a-zäöü]$/i;

/** Mouse (anywhere on root's document) or keys: event.timeStamp (the performance.now() clock) of each stroke. Returns off(). */
export function handStrokes(root: HTMLElement, kind: "mouse" | "keys", onStroke: (ms: number) => void): () => void {
  if (kind === "mouse") {
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (e.target as Element).closest?.(NOT_A_STROKE)) return;
      e.preventDefault(); // fast clicks would select text
      onStroke(e.timeStamp);
    };
    const doc = root.ownerDocument; // the margins beside the app count too
    doc.addEventListener("pointerdown", down);
    return () => doc.removeEventListener("pointerdown", down);
  }
  const key = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !LETTER.test(e.key) || (e.target as Element)?.closest?.("input, select")) return;
    onStroke(e.timeStamp);
  };
  window.addEventListener("keydown", key);
  return () => window.removeEventListener("keydown", key);
}
