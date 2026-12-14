// What the tuner shows, from the note tracker's frames: the note, and how far it is off in parts of a cent
// (NoteFrame.cents is rounded, which a strobe would show as steps).
import { NoteTracker } from "./note-tracker";
import { type Detector, midiFromHz } from "./pitch";

/** Within this many cents the note counts as in tune. */
export const TUNED_CENTS = 3;
const STROKE_FRAMES = 8;
const STROBE_FRAMES = 16; // the strobe shows every wobble, so it looks at a longer stretch
const STILL_CENTS = 0.7;
const PX_PER_CENT_MS = 0.0055;

/** cents: for the stroke and the number; fine: for the strobe. Both from the nearest note, not rounded. */
export type Reading = { midi: number; cents: number; fine: number };

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export class Tuning {
  private tracker: NoteTracker;
  private midi: number | null = null;
  private last: number[] = [];

  constructor(sampleRate: number, private o: { gateDb: number; a4: number; detector: Detector }) {
    this.tracker = new NoteTracker(sampleRate, o.gateDb, o.a4, o.detector);
  }

  /** null: silence. A pluck restarts the tracker for a few frames: the last reading stays while the string sounds. */
  frame(buf: Float32Array, tMs: number): Reading | null {
    const n = this.tracker.frame(buf, tMs);
    if (n.db < this.o.gateDb) {
      this.midi = null;
      this.last = [];
    } else if (n.stable !== null && n.hz !== null) {
      if (n.stable !== this.midi) this.last = [];
      this.midi = n.stable;
      this.last = [...this.last, 100 * (midiFromHz(n.hz, this.o.a4) - n.stable)].slice(-STROBE_FRAMES);
    }
    return this.midi === null ? null : { midi: this.midi, cents: mean(this.last.slice(-STROKE_FRAMES)), fine: mean(this.last) };
  }
}

/** How far the strobe's stripes run in dtMs: right when sharp, left when flat, the slower the closer. */
export const strobeStep = (fine: number, dtMs: number): number => (Math.abs(fine) < STILL_CENTS ? 0 : fine * dtMs * PX_PER_CENT_MS);
