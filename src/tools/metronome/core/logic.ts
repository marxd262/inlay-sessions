// The metronome's pure logic, moved from the old app (C:\dev\git\Metronome @71f040f, index.html between LOGIC-BEGIN
// and LOGIC-END) with types; the reasoning comments are the original's. Not moved: resolveTheme (themes are the
// toolkit's).

export function clampBpm(bpm: unknown): number {
  const n = Math.round(Number(bpm));
  if (Number.isNaN(n)) return 120;
  return Math.min(400, Math.max(20, n));
}

export function clampBpmPercent(pct: unknown): number {
  const n = Math.round(Number(pct));
  if (Number.isNaN(n)) return 100;
  return Math.min(150, Math.max(50, n));
}

export function computeEffectiveBpm(bpm: number, percent: number): number {
  return clampBpm(bpm * (percent / 100));
}

export function beatIntervalSeconds(bpm: number): number {
  return 60 / bpm;
}

// Slot levels. Ordered so cyclePatternLevel can step through them with modulo arithmetic, and so the gain table
// below can be indexed directly.
export const LEVEL_MUTED = 0;
export const LEVEL_QUIET = 1;
export const LEVEL_NORMAL = 2;
export const LEVEL_ACCENT = 3;
export const LEVEL_COUNT = 4;
export type Level = 0 | 1 | 2 | 3;

export const PATTERN_MIN = 1;
export const PATTERN_MAX = 64;

export type Pattern = { beats: number; division: number; preset: string; levels: number[] };

export function patternSlotCount(beats: number, division: number): number {
  return beats * division;
}

export function patternSlotIndex(beat: number, slot: number, division: number): number {
  return beat * division + slot;
}

// Vertical arrow-key movement in the wrapped grid. Beat blocks flow side by side and wrap, so "the block below" is
// beatsPerLine beats away, not one — the caller measures that count from the laid-out DOM and passes it in, which is
// what keeps this pure. Out-of-range targets return the index unchanged rather than clamping to the first or last
// slot: on the top and bottom lines the honest answer is "nothing above/below".
export function patternVerticalNeighbor(index: number, division: number, beats: number, beatsPerLine: number, direction: number): number {
  const perLine = Number.isFinite(beatsPerLine) && beatsPerLine >= 1 ? Math.floor(beatsPerLine) : 1;
  const beat = Math.floor(index / division);
  const slot = index % division;
  const target = beat + (direction < 0 ? -perLine : perLine);
  if (target < 0 || target >= beats) return index;
  return patternSlotIndex(target, slot, division);
}

function clampPatternValue(value: unknown, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(PATTERN_MAX, Math.max(PATTERN_MIN, n));
}

export function clampPatternBeats(value: unknown): number {
  return clampPatternValue(value, 4);
}

export function clampPatternDivision(value: unknown): number {
  return clampPatternValue(value, 1);
}

export function slotIntervalSeconds(bpm: number, division: number): number {
  return beatIntervalSeconds(bpm) / division;
}

// The three gain factors are exactly the ones the pre-pattern scheduler used (subdivision 0.4, unaccented beat 0.7,
// accent 1.0), so an equivalent pattern sounds identical to what the app produced before the editor existed.
export function levelGainFactor(level: number): number {
  const table = [0, 0.4, 0.7, 1.0];
  return table[level] === undefined ? table[LEVEL_NORMAL] : table[level];
}

export function levelIsAccent(level: number): boolean {
  return level === LEVEL_ACCENT;
}

export function cyclePatternLevel(level: unknown, direction: number): number {
  const current = Number.isInteger(level) ? (level as number) : LEVEL_NORMAL;
  const step = direction < 0 ? -1 : 1;
  return (((current + step) % LEVEL_COUNT) + LEVEL_COUNT) % LEVEL_COUNT;
}

export function patternLevelAt(pattern: Pattern | null | undefined, beat: number, slot: number): number {
  const levels = pattern && pattern.levels;
  const raw = levels ? levels[patternSlotIndex(beat, slot, pattern.division)] : undefined;
  return Number.isInteger(raw) ? (raw as number) : LEVEL_NORMAL;
}

export type Preset = { name: string; division: number; glyph: string; label: string; slots: number[] };

// Each preset describes the rhythm of ONE beat and is repeated across every beat: `slots` has `division` entries, 1
// for a slot that sounds and 0 for one that rests. `glyph` is the note value the division represents. Four presets
// rest on their own first slot; those bars carry no accent anywhere, which is the point of practising them.
export const PATTERN_PRESETS: Preset[] = [
  { name: "quarter", division: 1, glyph: "♩", label: "Quarter", slots: [1] },
  { name: "eighths", division: 2, glyph: "♫", label: "Eighths", slots: [1, 1] },
  { name: "offbeat-eighths", division: 2, glyph: "♫", label: "Offbeat eighths", slots: [0, 1] },
  { name: "triplets", division: 3, glyph: "♪³", label: "Triplet", slots: [1, 1, 1] },
  { name: "triplet-first-two", division: 3, glyph: "♪³", label: "Triplet, first two", slots: [1, 1, 0] },
  { name: "triplet-outer", division: 3, glyph: "♪³", label: "Triplet, outer two", slots: [1, 0, 1] },
  { name: "triplet-last-two", division: 3, glyph: "♪³", label: "Triplet, last two", slots: [0, 1, 1] },
  { name: "triplet-middle", division: 3, glyph: "♪³", label: "Triplet, middle only", slots: [0, 1, 0] },
  { name: "sixteenths", division: 4, glyph: "♬", label: "Sixteenths", slots: [1, 1, 1, 1] },
  { name: "offbeat-sixteenths", division: 4, glyph: "♬", label: "Sixteenth offbeats", slots: [0, 1, 0, 1] },
  { name: "gallop", division: 4, glyph: "♬", label: "Gallop", slots: [1, 1, 1, 0] },
  { name: "reverse-gallop", division: 4, glyph: "♬", label: "Reverse gallop", slots: [1, 0, 1, 1] },
  { name: "sixteenth-eighth-sixteenth", division: 4, glyph: "♬", label: "16th-8th-16th", slots: [1, 1, 0, 1] },
  { name: "dotted-eighth-sixteenth", division: 4, glyph: "♬", label: "Dotted eighth + 16th", slots: [1, 0, 0, 1] },
  { name: "sixteenth-dotted-eighth", division: 4, glyph: "♬", label: "16th + dotted eighth", slots: [1, 1, 0, 0] },
];

export function presetByName(name: unknown): Preset | null {
  return PATTERN_PRESETS.find((entry) => entry.name === name) || null;
}

function defaultLevelForSlot(beat: number, slot: number): number {
  if (slot !== 0) return LEVEL_QUIET;
  return beat === 0 ? LEVEL_ACCENT : LEVEL_NORMAL;
}

// Division comes from the template's own length, so a roster entry cannot disagree with itself about how many slots
// a beat has.
export function buildPresetLevels(beats: number, preset: { slots: number[] }): number[] {
  const slots = preset.slots;
  const levels: number[] = [];
  for (let beat = 0; beat < beats; beat++) for (let slot = 0; slot < slots.length; slot++) levels.push(slots[slot] ? defaultLevelForSlot(beat, slot) : LEVEL_MUTED);
  return levels;
}

// Names a pattern by what its levels actually are rather than by its division: seven presets share division 4, and
// changing the division preserves the old levels instead of rebuilding them, so only a full comparison can say whether
// the grid still matches the preset it came from. Called on user input and on load, never on a timing path.
export function presetForPattern(pattern: unknown): string {
  const source = (pattern && typeof pattern === "object" ? pattern : {}) as Partial<Pattern>;
  const levels = Array.isArray(source.levels) ? source.levels : [];
  for (const preset of PATTERN_PRESETS) {
    if (preset.division !== source.division) continue;
    const candidate = buildPresetLevels(source.beats as number, preset);
    if (candidate.length !== levels.length) continue;
    if (candidate.every((v, j) => v === levels[j])) return preset.name;
  }
  return "custom";
}

// Preserves every level by its (beat, slot) position rather than by flat index, so changing division does not shear
// the pattern sideways. Positions that did not exist before get the same defaults a preset would give them.
export function resizePatternLevels(levels: unknown[] | null, oldBeats: number, oldDivision: number, newBeats: number, newDivision: number): number[] {
  const result: number[] = [];
  for (let beat = 0; beat < newBeats; beat++)
    for (let slot = 0; slot < newDivision; slot++) {
      const survives = beat < oldBeats && slot < oldDivision;
      const previous = survives && levels ? levels[patternSlotIndex(beat, slot, oldDivision)] : undefined;
      result.push(Number.isInteger(previous) && (previous as number) >= LEVEL_MUTED && (previous as number) <= LEVEL_ACCENT ? (previous as number) : defaultLevelForSlot(beat, slot));
    }
  return result;
}

export function parseSavedSettings(json: unknown): Record<string, any> | null {
  try {
    const parsed = JSON.parse(json as string);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

// Guards against a hand-edited or truncated save: clamps both dimensions, then forces the level array to exactly
// beats * division entries.
export function normalizePattern(pattern: unknown): Pattern {
  const source = (pattern && typeof pattern === "object" ? pattern : {}) as Record<string, unknown>;
  const beats = clampPatternBeats(source.beats);
  const division = clampPatternDivision(source.division);
  const levels = resizePatternLevels(Array.isArray(source.levels) ? source.levels : null, beats, division, beats, division);
  // A saved name from an older roster ('none', in particular) matches no option. Anything not in today's roster is
  // re-derived from the levels instead.
  const saved = source.preset;
  const known = saved === "custom" || presetByName(saved) !== null;
  const preset = known ? (saved as string) : presetForPattern({ beats, division, levels });
  return { beats, division, preset, levels };
}

// The four values the retired Subdivision <select> could hold. That control no longer exists, so this map must never
// gain entries. It is deliberately separate from PATTERN_PRESETS.
export const LEGACY_SUBDIVISION_DIVISIONS: Readonly<Record<string, number>> = Object.freeze({ none: 1, eighths: 2, triplets: 3, sixteenths: 4 });

// A save written before the pattern editor existed has its meter and accents rebuilt from the old fields rather than
// being reset to the default — Metronome is the source, because three per-mode patterns collapsed into one and
// Metronome is the tab a user is likeliest to have set.
export function migrateLegacyPattern(parsed: unknown, defaults: { topBar: { pattern: Pattern } }): Pattern {
  const fallback = normalizePattern(defaults.topBar.pattern);
  if (!parsed || typeof parsed !== "object") return fallback;
  const topBar = (parsed as Record<string, any>).topBar;
  if (!topBar || typeof topBar !== "object") return fallback;
  if (topBar.pattern && typeof topBar.pattern === "object") return normalizePattern(topBar.pattern);

  const division = LEGACY_SUBDIVISION_DIVISIONS[topBar.subdivision] || 1;
  const met = (parsed as Record<string, any>).metronome;
  const legacy = met && typeof met === "object" ? met : {};
  const beats = clampPatternBeats(legacy.timeSigNum);
  const accents = Array.isArray(legacy.accentPattern) ? legacy.accentPattern : [];
  const levels: number[] = [];
  for (let beat = 0; beat < beats; beat++)
    for (let slot = 0; slot < division; slot++) levels.push(slot !== 0 ? LEVEL_QUIET : accents[beat] ? LEVEL_ACCENT : LEVEL_NORMAL);
  const migrated: Pattern = { beats, division, preset: "custom", levels };
  migrated.preset = presetForPattern(migrated);
  return migrated;
}

export type PlayheadEntry = { time: number; slot: number; runId: number; generation: number };

// Scans by time rather than by ring position, so a wrapped buffer needs no bookkeeping. Rejecting stale
// runId/generation here is what stops a highlight surviving a stop-then-start or a mid-playback grid resize.
export function findPlayheadEntry(entries: (PlayheadEntry | null)[] | unknown, now: number, runId: number, generation: number): PlayheadEntry | null {
  if (!Array.isArray(entries)) return null;
  let best: PlayheadEntry | null = null;
  for (const candidate of entries as (PlayheadEntry | null)[]) {
    if (!candidate) continue;
    if (candidate.runId !== runId || candidate.generation !== generation) continue;
    if (candidate.time > now) continue;
    if (best === null || candidate.time > best.time) best = candidate;
  }
  return best;
}

export function bpmFromTapTimestamps(timestamps: unknown): number | null {
  if (!Array.isArray(timestamps) || timestamps.length < 2) return null;
  const diffs: number[] = [];
  for (let i = 1; i < timestamps.length; i++) {
    const diff = timestamps[i] - timestamps[i - 1];
    if (diff > 0 && diff <= 2000) diffs.push(diff);
  }
  if (diffs.length === 0) return null;
  const avg = diffs.reduce((a, b) => a + b, 0) / diffs.length;
  return clampBpm(60000 / avg);
}

export type Direction = "up" | "down" | null;
export type RampRuntime = { currentBpm: number; direction: Direction; beatsIntoStep: number };
export type RampSettings = { startBpm: number; stopBpm: number; scaleMode: "percent" | "fixed"; scaleAmount: number; stepBars: number };

export function inferRampDirection(startBpm: number, stopBpm: number): Direction {
  if (startBpm === stopBpm) return null;
  return startBpm < stopBpm ? "up" : "down";
}

// One beat of a running ramp. Direction is DERIVED from where the tempo sits against the live target rather than
// stored on the runtime: the target can move mid-run, and a ramp that stored "arrived, no direction" could never set
// off again when it did. Returns a fresh runtime; the caller owns the assignment.
export function advanceRampRuntime(runtime: RampRuntime, ramp: Pick<RampSettings, "stopBpm" | "scaleMode" | "scaleAmount">, beatsPerStep: number): RampRuntime {
  const beatsIntoStep = runtime.beatsIntoStep + 1;
  const direction = inferRampDirection(runtime.currentBpm, ramp.stopBpm);
  if (direction === null || beatsIntoStep < beatsPerStep) return { currentBpm: runtime.currentBpm, direction, beatsIntoStep };
  return { currentBpm: computeNextRampBpm(runtime.currentBpm, direction, ramp.scaleMode, ramp.scaleAmount, ramp.stopBpm), direction, beatsIntoStep: 0 };
}

export function computeNextRampBpm(currentBpm: number, direction: Direction, scaleMode: string, scaleAmount: number, stopBpm: number): number {
  if (direction === null) return stopBpm;
  const delta = scaleMode === "percent" ? currentBpm * (scaleAmount / 100) : scaleAmount;
  let next = direction === "up" ? currentBpm + delta : currentBpm - delta;
  next = direction === "up" ? Math.min(next, stopBpm) : Math.max(next, stopBpm);
  let rounded = Math.round(next);
  // A tiny step (e.g. 2% of a low BPM) can round back to currentBpm, stalling the ramp forever since beatsIntoStep
  // resets without the tempo ever changing. Force at least a 1-BPM move toward the target, still clamped at stopBpm.
  if (direction === "up" && rounded <= currentBpm) rounded = Math.min(currentBpm + 1, stopBpm);
  else if (direction === "down" && rounded >= currentBpm) rounded = Math.max(currentBpm - 1, stopBpm);
  return rounded;
}

export function barsToBeats(bars: number, timeSigNumerator: number): number {
  return bars * timeSigNumerator;
}

export function computeSlowBpm(baseBpm: number, deltaPercent: number): number {
  return clampBpm(baseBpm * (1 - deltaPercent / 100));
}

export type Phase = "slow" | "break" | "fast";

export function buildPracticePhaseSequence(beatsPerPhase: number, breakBeats: number): Phase[] {
  const seq: Phase[] = [];
  for (let i = 0; i < beatsPerPhase; i++) seq.push("slow");
  for (let i = 0; i < breakBeats; i++) seq.push("break");
  for (let i = 0; i < beatsPerPhase; i++) seq.push("fast");
  for (let i = 0; i < breakBeats; i++) seq.push("break");
  return seq;
}

export function bpmForPhase(phase: Phase, baseBpm: number, slowBpm: number): number {
  return phase === "fast" ? baseBpm : slowBpm;
}

export function serializeSettings(state: unknown): string {
  return JSON.stringify(state);
}

export function deserializeSettings<T extends Record<string, object>>(json: unknown, defaults: T): T {
  const merged = JSON.parse(JSON.stringify(defaults)) as T;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json as string);
  } catch {
    return merged;
  }
  if (!parsed || typeof parsed !== "object") return merged;
  for (const section of Object.keys(defaults)) {
    const part = (parsed as Record<string, unknown>)[section];
    if (part && typeof part === "object") Object.assign(merged[section], part);
  }
  return merged;
}

export function clampPositiveInt(value: unknown, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return fallback;
  return n;
}

export const COUNT_IN_MAX = 16;

// Zero is a legal count-in (it means off), so this can't reuse clampPositiveInt. An empty string is "no number", not
// zero — Number('') is 0, which would silently turn a cleared field into a valid value.
export function clampCountIn(value: unknown, fallback: number): number {
  if (value === null || (typeof value === "string" && value.trim() === "")) return fallback;
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(COUNT_IN_MAX, Math.max(0, n));
}

export function wasValueClamped(rawValue: unknown, clampedValue: number, decimals?: number): boolean {
  const n = Number(rawValue);
  if (!Number.isFinite(n)) return true;
  const scale = Math.pow(10, decimals || 0);
  const rounded = Math.round(n * scale) / scale;
  return rounded !== clampedValue;
}

export function practiceSegmentIndex(sequenceIndex: number, beatsPerPhase: number, breakBeats: number): number {
  if (sequenceIndex < beatsPerPhase) return 0;
  if (sequenceIndex < beatsPerPhase + breakBeats) return 1;
  if (sequenceIndex < beatsPerPhase + breakBeats + beatsPerPhase) return 2;
  return 3;
}

export function practicePhasePosition(sequenceIndex: number, beatsPerPhase: number, breakBeats: number): number {
  if (sequenceIndex < beatsPerPhase) return sequenceIndex;
  if (sequenceIndex < beatsPerPhase + breakBeats) return sequenceIndex - beatsPerPhase;
  if (sequenceIndex < beatsPerPhase + breakBeats + beatsPerPhase) return sequenceIndex - (beatsPerPhase + breakBeats);
  return sequenceIndex - (beatsPerPhase + breakBeats + beatsPerPhase);
}

export function buildQuickSelectValues(presets: number[], currentValue: number): number[] {
  const values = presets.includes(currentValue) ? presets.slice() : presets.concat([currentValue]);
  return values.sort((a, b) => a - b);
}
