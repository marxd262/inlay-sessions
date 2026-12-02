/**
 * Every analysis constant with its provenance (course | spec | derived | measured | literature | UNVERIFIED).
 * Values are mutable only so the parameter sweep (choose-params.test.ts) can try alternatives.
 */
export type Param<T = number> = { value: T; source: string };

export const P = {
  windowPeriods: { value: 3, source: "measured: choose-params.test.ts; tests 1, 3, 5, 6, 9, 17 pass for 2.5–4 periods at 20 ms minimum, middle taken" },
  windowMinSec: { value: 0.02, source: "measured: choose-params.test.ts; at 3 periods 10–25 ms pass (30 ms fails test 5 overshoot), middle taken" },
  hop: { value: 256, source: "spec: hop ≤ 256 samples" },
  clarityMin: { value: 0.7, source: "measured: choose-params.test.ts; every value in 0.5–0.95 passes, midpoint taken (weakly constrained)" },
  marginDb: { value: 17.5, source: "measured: choose-params.test.ts; tests 1–6, 8, 9, 17 pass for 16–19 dB, midpoint taken" },
  minHz: { value: 77.78, source: "derived: low E (82.41 Hz) minus one semitone" },
  maxHz: { value: 1661.2, source: "derived: high e fret 24 (E6, 1318.5 Hz) + whole-step bend + 200 c vibrato (+400 c)" },
  floorMinRms: { value: 2 ** -24, source: "derived: half an LSB of 24-bit audio, so digital silence still gives a positive floor" },
  attackStableSec: { value: 0.03, source: "UNVERIFIED" },
  attackCents: { value: 50, source: "derived: half a semitone, so the frames belong to one note" },
  minHeldSec: { value: 0.4, source: "spec" },
  dropSec: { value: 0.06, source: "spec" },
  foldCents: { value: 600, source: "spec (derived: > 330 c = 200 c bend + 130 c vibrato)" },
  runningMedianFrames: { value: 64, source: "derived: ≈ 0.35 s at ≥ 172 frames/s, longer than one cycle at 3 Hz" },
  repluckDb: { value: 12, source: "UNVERIFIED (NoteLearner's pluck rule: a jump ≥ 12 dB)" },
  repluckRefSec: { value: 0.05, source: "UNVERIFIED" },
  reversalCents: { value: 5, source: "spec" },
  minCycles: { value: 4, source: "literature: Sage Encyclopedia of Music in the Social and Behavioral Sciences, 'Vibrato'" },
  onsetHalfCycleCents: { value: 15, source: "spec" },
  driftCents: { value: 15, source: "spec" },
  freePlayTolCents: { value: 10, source: "derived: the most common trough tolerance in the exercise table" },
  freeRefSec: { value: 0.1, source: "UNVERIFIED" },
  straightMinSec: { value: 0.15, source: "UNVERIFIED" },
  endSlideSec: { value: 0.08, source: "spec" },
  endSlideCents: { value: 30, source: "spec" },
  maskShareMax: { value: 0.2, source: "UNVERIFIED" },
  reachTolCents: { value: 15, source: "spec" },
  releaseDropCents: { value: 50, source: "UNVERIFIED" },
  landingTolCents: { value: 15, source: "spec" },
  landingHoldSec: { value: 0.05, source: "UNVERIFIED" },
  holdCycleFallbackSec: { value: 0.2, source: "derived: one cycle at 5 Hz, the middle of the usual 4–7 Hz range (literature: Sage, 'Vibrato')" },
  nearMissMargin: { value: 0.25, source: "UNVERIFIED" },
  tuningTolCents: { value: 5, source: "UNVERIFIED" },
  noiseFloorSec: { value: 2, source: "spec" },
  passCount: { value: 3, source: "spec" },
};

export const SUBDIVISIONS: Param<number[]> = { value: [1, 2, 3, 4, 6], source: "spec" };

/** Lookahead scheduling, Chris Wilson, "A Tale of Two Clocks" (web.dev/articles/audio-scheduling). */
export const SCHEDULER = {
  lookaheadMs: { value: 25, source: "literature: Wilson, 'A Tale of Two Clocks' (timer interval 25 ms)" },
  scheduleAheadSec: { value: 0.1, source: "literature: Wilson, 'A Tale of Two Clocks' (scheduleAheadTime 0.1 s)" },
};
