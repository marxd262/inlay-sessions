// The old metronome's logic tests (C:\dev\git\Metronome @71f040f, tests/logic.test.js), moved as they were:
// the same names and assertions through a small node:assert shim. The theme tests stayed behind (themes are the
// toolkit's).
import { expect, it } from "vitest";
import * as Logic from "./logic";

// the tests feed junk on purpose (strings, null, NaN): the functions are called untyped here
const L = Logic as any;
const assert = {
  equal: (a: unknown, b: unknown, m?: string) => expect(a, m).toBe(b),
  notEqual: (a: unknown, b: unknown, m?: string) => expect(a, m).not.toBe(b),
  deepEqual: (a: unknown, b: unknown, m?: string) => expect(a, m).toEqual(b),
  ok: (v: unknown, m?: string) => expect(v, m).toBeTruthy(),
};

it('clampBpm clamps below minimum to 20', () => {
  const { clampBpm } = L;
  assert.equal(clampBpm(5), 20);
});

it('clampBpm clamps above maximum to 400', () => {
  const { clampBpm } = L;
  assert.equal(clampBpm(1000), 400);
});

it('clampBpm rounds and passes through in-range values', () => {
  const { clampBpm } = L;
  assert.equal(clampBpm(120.4), 120);
});

it('clampBpmPercent clamps to the 50-150 range', () => {
  const { clampBpmPercent } = L;
  assert.equal(clampBpmPercent(10), 50);
  assert.equal(clampBpmPercent(999), 150);
  assert.equal(clampBpmPercent(80), 80);
});

it('computeEffectiveBpm scales bpm by percent and clamps', () => {
  const { computeEffectiveBpm } = L;
  assert.equal(computeEffectiveBpm(120, 50), 60);
  assert.equal(computeEffectiveBpm(120, 100), 120);
  assert.equal(computeEffectiveBpm(300, 150), 400);
});

it('beatIntervalSeconds converts bpm to seconds per beat', () => {
  const { beatIntervalSeconds } = L;
  assert.equal(beatIntervalSeconds(60), 1);
  assert.equal(beatIntervalSeconds(120), 0.5);
});

it('bpmFromTapTimestamps returns null with fewer than 2 taps', () => {
  const { bpmFromTapTimestamps } = L;
  assert.equal(bpmFromTapTimestamps([]), null);
  assert.equal(bpmFromTapTimestamps([1000]), null);
});

it('bpmFromTapTimestamps computes bpm from average interval', () => {
  const { bpmFromTapTimestamps } = L;
  // Four taps exactly 500ms apart = 120 BPM
  assert.equal(bpmFromTapTimestamps([0, 500, 1000, 1500]), 120);
});

it('bpmFromTapTimestamps ignores a gap larger than 2000ms', () => {
  const { bpmFromTapTimestamps } = L;
  // First two taps 5000ms apart (stale), last two 500ms apart (120 BPM)
  assert.equal(bpmFromTapTimestamps([0, 5000, 5500, 6000]), 120);
});

it('inferRampDirection detects up, down, and equal', () => {
  const { inferRampDirection } = L;
  assert.equal(inferRampDirection(80, 140), 'up');
  assert.equal(inferRampDirection(140, 80), 'down');
  assert.equal(inferRampDirection(100, 100), null);
});

it('computeNextRampBpm steps up by a fixed amount and clamps at stop', () => {
  const { computeNextRampBpm } = L;
  assert.equal(computeNextRampBpm(96, 'up', 'fixed', 5, 100), 100);
  assert.equal(computeNextRampBpm(80, 'up', 'fixed', 5, 140), 85);
});

it('computeNextRampBpm steps down by a percentage and clamps at stop', () => {
  const { computeNextRampBpm } = L;
  assert.equal(computeNextRampBpm(100, 'down', 'percent', 10, 95), 95);
  assert.equal(computeNextRampBpm(100, 'down', 'percent', 10, 50), 90);
});

it('computeNextRampBpm holds at stop when direction is null', () => {
  const { computeNextRampBpm } = L;
  assert.equal(computeNextRampBpm(100, null, 'fixed', 5, 100), 100);
});

const RAMP = { stopBpm: 140, scaleMode: 'fixed', scaleAmount: 5 };

it('advanceRampRuntime only counts beats until a step is due', () => {
  const { advanceRampRuntime } = L;
  const next = advanceRampRuntime({ currentBpm: 100, beatsIntoStep: 0 }, RAMP, 4);
  assert.deepEqual(next, { currentBpm: 100, direction: 'up', beatsIntoStep: 1 });
});

it('advanceRampRuntime steps the tempo and resets the count when one is due', () => {
  const { advanceRampRuntime } = L;
  const next = advanceRampRuntime({ currentBpm: 100, beatsIntoStep: 3 }, RAMP, 4);
  assert.deepEqual(next, { currentBpm: 105, direction: 'up', beatsIntoStep: 0 });
});

it('advanceRampRuntime holds once the tempo has reached the target', () => {
  const { advanceRampRuntime } = L;
  const next = advanceRampRuntime({ currentBpm: 140, beatsIntoStep: 3 }, RAMP, 4);
  assert.equal(next.currentBpm, 140);
  assert.equal(next.direction, null);
});

it('advanceRampRuntime sets off again when the target moves away from a held tempo', () => {
  // The reason direction is derived rather than stored: a ramp that has arrived
  // used to record "no direction" and never move again, so raising the target
  // after sitting at the top did nothing at all.
  const { advanceRampRuntime } = L;
  const held = { currentBpm: 140, beatsIntoStep: 9 };
  const raised = advanceRampRuntime(held, { stopBpm: 160, scaleMode: 'fixed', scaleAmount: 5 }, 4);
  assert.equal(raised.direction, 'up');
  assert.equal(raised.currentBpm, 145);
});

it('advanceRampRuntime walks back down when the target drops below the tempo', () => {
  const { advanceRampRuntime } = L;
  const held = { currentBpm: 140, beatsIntoStep: 9 };
  const lowered = advanceRampRuntime(held, { stopBpm: 120, scaleMode: 'fixed', scaleAmount: 5 }, 4);
  assert.equal(lowered.direction, 'down');
  assert.equal(lowered.currentBpm, 135);
});

it('advanceRampRuntime leaves the runtime it was given untouched', () => {
  const { advanceRampRuntime } = L;
  const runtime = { currentBpm: 100, direction: 'up', beatsIntoStep: 3 };
  advanceRampRuntime(runtime, RAMP, 4);
  assert.deepEqual(runtime, { currentBpm: 100, direction: 'up', beatsIntoStep: 3 });
});

it('computeNextRampBpm forces at least a 1 BPM move when the step rounds to zero', () => {
  const { computeNextRampBpm } = L;
  // 2% of 20 BPM is 0.4, which rounds back down to 20 and would stall forever.
  assert.equal(computeNextRampBpm(20, 'up', 'percent', 2, 400), 21);
});

it('barsToBeats multiplies bars by the time signature numerator', () => {
  const { barsToBeats } = L;
  assert.equal(barsToBeats(4, 4), 16);
  assert.equal(barsToBeats(2, 7), 14);
});

it('computeSlowBpm applies the delta percent below base', () => {
  const { computeSlowBpm } = L;
  assert.equal(computeSlowBpm(120, 50), 60);
  assert.equal(computeSlowBpm(120, 25), 90);
});

it('computeSlowBpm clamps to the 20-400 BPM range instead of flooring at 1', () => {
  const { computeSlowBpm } = L;
  // 20 * (1 - 0.9) = 2, which is below the app's documented 20-400 BPM range.
  assert.equal(computeSlowBpm(20, 90), 20);
});

it('buildPracticePhaseSequence builds slow/break/fast/break with a single break beat', () => {
  const { buildPracticePhaseSequence } = L;
  assert.deepEqual(
    buildPracticePhaseSequence(2, 1),
    ['slow', 'slow', 'break', 'fast', 'fast', 'break']
  );
  assert.deepEqual(
    buildPracticePhaseSequence(1, 1),
    ['slow', 'break', 'fast', 'break']
  );
});

it('buildPracticePhaseSequence repeats break beats to match a full bar', () => {
  const { buildPracticePhaseSequence } = L;
  assert.deepEqual(
    buildPracticePhaseSequence(2, 3),
    ['slow', 'slow', 'break', 'break', 'break', 'fast', 'fast', 'break', 'break', 'break']
  );
});

it('bpmForPhase returns base for fast and slow bpm for slow/break', () => {
  const { bpmForPhase } = L;
  assert.equal(bpmForPhase('fast', 120, 60), 120);
  assert.equal(bpmForPhase('slow', 120, 60), 60);
  assert.equal(bpmForPhase('break', 120, 60), 60);
});

it('serializeSettings round-trips through JSON', () => {
  const { serializeSettings } = L;
  const state = { metronome: { bpm: 100 } };
  assert.equal(serializeSettings(state), JSON.stringify(state));
});

it('deserializeSettings merges saved values over defaults', () => {
  const { deserializeSettings } = L;
  const defaults = { metronome: { bpm: 120, percent: 100 }, ramp: { startBpm: 80 } };
  const saved = JSON.stringify({ metronome: { bpm: 90 } });
  assert.deepEqual(deserializeSettings(saved, defaults), {
    metronome: { bpm: 90, percent: 100 },
    ramp: { startBpm: 80 },
  });
});

it('deserializeSettings falls back to defaults on invalid JSON', () => {
  const { deserializeSettings } = L;
  const defaults = { metronome: { bpm: 120 } };
  assert.deepEqual(deserializeSettings('not json', defaults), { metronome: { bpm: 120 } });
});

it('deserializeSettings falls back to defaults on missing input', () => {
  const { deserializeSettings } = L;
  const defaults = { metronome: { bpm: 120 } };
  assert.deepEqual(deserializeSettings(null, defaults), { metronome: { bpm: 120 } });
});

it('clampPositiveInt returns the fallback for non-positive or non-numeric input', () => {
  const { clampPositiveInt } = L;
  assert.equal(clampPositiveInt(0, 4), 4);
  assert.equal(clampPositiveInt(-3, 4), 4);
  assert.equal(clampPositiveInt('abc', 4), 4);
});

it('clampPositiveInt rounds and passes through positive input', () => {
  const { clampPositiveInt } = L;
  assert.equal(clampPositiveInt(3.6, 4), 4);
  assert.equal(clampPositiveInt(7, 4), 7);
});

it('clampCountIn allows 0 (count-in off) and rounds to a whole number of beats', () => {
  const { clampCountIn } = L;
  assert.equal(clampCountIn(0, 0), 0);
  assert.equal(clampCountIn(4, 0), 4);
  assert.equal(clampCountIn(3.6, 0), 4);
  assert.equal(clampCountIn('8', 0), 8);
});

it('clampCountIn pins out-of-range input to 0..COUNT_IN_MAX', () => {
  const { clampCountIn, COUNT_IN_MAX } = L;
  assert.equal(COUNT_IN_MAX, 16);
  assert.equal(clampCountIn(-3, 0), 0);
  assert.equal(clampCountIn(17, 0), 16);
  assert.equal(clampCountIn(9999, 0), 16);
});

it('clampCountIn returns the fallback for non-numeric input', () => {
  const { clampCountIn } = L;
  assert.equal(clampCountIn('abc', 0), 0);
  assert.equal(clampCountIn(undefined, 0), 0);
  assert.equal(clampCountIn(NaN, 2), 2);
  assert.equal(clampCountIn('', 2), 2);
});

it('wasValueClamped is false when the rounded raw value matches the clamped result', () => {
  const { wasValueClamped } = L;
  assert.equal(wasValueClamped(120, 120, 0), false);
  assert.equal(wasValueClamped(120.4, 120, 0), false); // plain rounding, not a boundary clamp
});

it('wasValueClamped is true when the raw value was out of range', () => {
  const { wasValueClamped } = L;
  assert.equal(wasValueClamped(999, 400, 0), true);
  assert.equal(wasValueClamped(5, 20, 0), true);
});

it('wasValueClamped is true for non-numeric input regardless of the fallback', () => {
  const { wasValueClamped } = L;
  assert.equal(wasValueClamped('abc', 120, 0), true);
});

it('wasValueClamped respects the decimals argument', () => {
  const { wasValueClamped } = L;
  assert.equal(wasValueClamped(2.3, 2.3, 1), false);
  assert.equal(wasValueClamped(-1, 0.1, 1), true);
});

it('practiceSegmentIndex maps sequence position to the slow/break/fast/break segments', () => {
  const { practiceSegmentIndex } = L;
  // beatsPerPhase=2, breakBeats=3 -> slow[0,1] break[2,3,4] fast[5,6] break[7,8,9]
  assert.equal(practiceSegmentIndex(0, 2, 3), 0);
  assert.equal(practiceSegmentIndex(1, 2, 3), 0);
  assert.equal(practiceSegmentIndex(2, 2, 3), 1);
  assert.equal(practiceSegmentIndex(4, 2, 3), 1);
  assert.equal(practiceSegmentIndex(5, 2, 3), 2);
  assert.equal(practiceSegmentIndex(6, 2, 3), 2);
  assert.equal(practiceSegmentIndex(7, 2, 3), 3);
  assert.equal(practiceSegmentIndex(9, 2, 3), 3);
});

it('practiceSegmentIndex handles a single beat per phase and a single break beat', () => {
  const { practiceSegmentIndex } = L;
  // beatsPerPhase=1, breakBeats=1 -> slow[0] break[1] fast[2] break[3]
  assert.equal(practiceSegmentIndex(0, 1, 1), 0);
  assert.equal(practiceSegmentIndex(1, 1, 1), 1);
  assert.equal(practiceSegmentIndex(2, 1, 1), 2);
  assert.equal(practiceSegmentIndex(3, 1, 1), 3);
});

it('practicePhasePosition returns the 0-based position within the current phase', () => {
  const { practicePhasePosition } = L;
  // beatsPerPhase=2, breakBeats=3 -> slow[0,1] break[2,3,4] fast[5,6] break[7,8,9]
  assert.equal(practicePhasePosition(0, 2, 3), 0);
  assert.equal(practicePhasePosition(1, 2, 3), 1);
  assert.equal(practicePhasePosition(2, 2, 3), 0);
  assert.equal(practicePhasePosition(4, 2, 3), 2);
  assert.equal(practicePhasePosition(5, 2, 3), 0);
  assert.equal(practicePhasePosition(6, 2, 3), 1);
  assert.equal(practicePhasePosition(7, 2, 3), 0);
  assert.equal(practicePhasePosition(9, 2, 3), 2);
});

it('practicePhasePosition handles a single beat per phase and a single break beat', () => {
  const { practicePhasePosition } = L;
  assert.equal(practicePhasePosition(0, 1, 1), 0);
  assert.equal(practicePhasePosition(1, 1, 1), 0);
  assert.equal(practicePhasePosition(2, 1, 1), 0);
  assert.equal(practicePhasePosition(3, 1, 1), 0);
});

it('buildQuickSelectValues returns the presets unchanged when the current value already matches one', () => {
  const { buildQuickSelectValues } = L;
  assert.deepEqual(buildQuickSelectValues([60, 80, 100, 120, 140], 100), [60, 80, 100, 120, 140]);
});

it('buildQuickSelectValues inserts the current value at its sorted position when absent', () => {
  const { buildQuickSelectValues } = L;
  assert.deepEqual(buildQuickSelectValues([60, 80, 100, 120, 140], 137), [60, 80, 100, 120, 137, 140]);
});

it('buildQuickSelectValues inserts a current value below every preset at the front', () => {
  const { buildQuickSelectValues } = L;
  assert.deepEqual(buildQuickSelectValues([60, 80, 100], 20), [20, 60, 80, 100]);
});

it('buildQuickSelectValues appends a current value above every preset at the end', () => {
  const { buildQuickSelectValues } = L;
  assert.deepEqual(buildQuickSelectValues([60, 80, 100], 400), [60, 80, 100, 400]);
});

it('patternSlotIndex is row-major over division', () => {
  const { patternSlotIndex } = L;
  assert.equal(patternSlotIndex(0, 0, 4), 0);
  assert.equal(patternSlotIndex(0, 3, 4), 3);
  assert.equal(patternSlotIndex(1, 0, 4), 4);
  assert.equal(patternSlotIndex(2, 1, 3), 7);
});

it('patternSlotCount multiplies beats by division', () => {
  const { patternSlotCount } = L;
  assert.equal(patternSlotCount(4, 1), 4);
  assert.equal(patternSlotCount(7, 5), 35);
  assert.equal(patternSlotCount(64, 64), 4096);
});

it('clampPatternBeats holds the 1-64 range and falls back on junk', () => {
  const { clampPatternBeats } = L;
  assert.equal(clampPatternBeats(0), 1);
  assert.equal(clampPatternBeats(1), 1);
  assert.equal(clampPatternBeats(64), 64);
  assert.equal(clampPatternBeats(65), 64);
  assert.equal(clampPatternBeats(7.4), 7);
  assert.equal(clampPatternBeats('abc'), 4);
  assert.equal(clampPatternBeats(undefined), 4);
});

it('clampPatternDivision holds the 1-64 range and falls back to 1', () => {
  const { clampPatternDivision } = L;
  assert.equal(clampPatternDivision(0), 1);
  assert.equal(clampPatternDivision(64), 64);
  assert.equal(clampPatternDivision(100), 64);
  assert.equal(clampPatternDivision(null), 1);
});

it('slotIntervalSeconds divides the beat evenly', () => {
  const { slotIntervalSeconds } = L;
  assert.equal(slotIntervalSeconds(60, 1), 1);
  assert.equal(slotIntervalSeconds(60, 4), 0.25);
  assert.equal(slotIntervalSeconds(120, 5), 0.1);
});

it('levelGainFactor reproduces the pre-existing gain values', () => {
  const { levelGainFactor, LEVEL_MUTED, LEVEL_QUIET, LEVEL_NORMAL, LEVEL_ACCENT } =
    L;
  assert.equal(levelGainFactor(LEVEL_MUTED), 0);
  assert.equal(levelGainFactor(LEVEL_QUIET), 0.4);
  assert.equal(levelGainFactor(LEVEL_NORMAL), 0.7);
  assert.equal(levelGainFactor(LEVEL_ACCENT), 1);
  assert.equal(levelGainFactor(99), 0.7);
});

it('levelIsAccent is true only for the accent level', () => {
  const { levelIsAccent, LEVEL_QUIET, LEVEL_NORMAL, LEVEL_ACCENT } =
    L;
  assert.equal(levelIsAccent(LEVEL_ACCENT), true);
  assert.equal(levelIsAccent(LEVEL_NORMAL), false);
  assert.equal(levelIsAccent(LEVEL_QUIET), false);
});

it('cyclePatternLevel wraps forward and backward through four levels', () => {
  const { cyclePatternLevel } = L;
  assert.equal(cyclePatternLevel(0, 1), 1);
  assert.equal(cyclePatternLevel(3, 1), 0);
  assert.equal(cyclePatternLevel(0, -1), 3);
  assert.equal(cyclePatternLevel(2, -1), 1);
});

it('cyclePatternLevel treats a non-integer level as normal', () => {
  const { cyclePatternLevel } = L;
  assert.equal(cyclePatternLevel(undefined, 1), 3);
});

it('patternLevelAt reads a slot and defaults a missing one to normal', () => {
  const { patternLevelAt } = L;
  const pattern = { beats: 2, division: 2, levels: [3, 1, 2, 0] };
  assert.equal(patternLevelAt(pattern, 0, 0), 3);
  assert.equal(patternLevelAt(pattern, 1, 1), 0);
  assert.equal(patternLevelAt({ beats: 1, division: 1, levels: [] }, 0, 0), 2);
});

it('every preset carries one template entry per slot of its division', () => {
  const { PATTERN_PRESETS } = L;
  assert.equal(PATTERN_PRESETS.length, 15);
  const names = new Set();
  for (const entry of PATTERN_PRESETS) {
    assert.equal(entry.slots.length, entry.division, entry.name);
    assert.ok(entry.slots.every((s: number) => s === 0 || s === 1), entry.name);
    assert.ok(entry.slots.includes(1), entry.name + ' is entirely silent');
    assert.notEqual(entry.name, 'custom');
    assert.equal(names.has(entry.name), false, 'duplicate name ' + entry.name);
    names.add(entry.name);
    assert.ok(entry.glyph.length > 0, entry.name);
    assert.ok(entry.label.length > 0, entry.name);
  }
});

// Pins the roster's exact contents. Every other roster test either checks
// structure (shape, uniqueness) or derives its expectation from `slots`
// itself, so none of them can catch a wrong template landing in
// PATTERN_PRESETS — this is the one test that would. Glyphs are written as
// \u escapes so an editor cannot silently swap in a different character.
it('PATTERN_PRESETS matches the authoritative roster table', () => {
  const { PATTERN_PRESETS } = L;
  const expected = [
    { name: 'quarter',                    division: 1, glyph: '♩',       label: 'Quarter',              slots: [1] },
    { name: 'eighths',                    division: 2, glyph: '♫',       label: 'Eighths',              slots: [1, 1] },
    { name: 'offbeat-eighths',            division: 2, glyph: '♫',       label: 'Offbeat eighths',      slots: [0, 1] },
    { name: 'triplets',                   division: 3, glyph: '♪³', label: 'Triplet',              slots: [1, 1, 1] },
    { name: 'triplet-first-two',          division: 3, glyph: '♪³', label: 'Triplet, first two',   slots: [1, 1, 0] },
    { name: 'triplet-outer',              division: 3, glyph: '♪³', label: 'Triplet, outer two',   slots: [1, 0, 1] },
    { name: 'triplet-last-two',           division: 3, glyph: '♪³', label: 'Triplet, last two',    slots: [0, 1, 1] },
    { name: 'triplet-middle',             division: 3, glyph: '♪³', label: 'Triplet, middle only', slots: [0, 1, 0] },
    { name: 'sixteenths',                 division: 4, glyph: '♬',       label: 'Sixteenths',           slots: [1, 1, 1, 1] },
    { name: 'offbeat-sixteenths',         division: 4, glyph: '♬',       label: 'Sixteenth offbeats',   slots: [0, 1, 0, 1] },
    { name: 'gallop',                     division: 4, glyph: '♬',       label: 'Gallop',               slots: [1, 1, 1, 0] },
    { name: 'reverse-gallop',             division: 4, glyph: '♬',       label: 'Reverse gallop',       slots: [1, 0, 1, 1] },
    { name: 'sixteenth-eighth-sixteenth', division: 4, glyph: '♬',       label: '16th-8th-16th',        slots: [1, 1, 0, 1] },
    { name: 'dotted-eighth-sixteenth',    division: 4, glyph: '♬',       label: 'Dotted eighth + 16th', slots: [1, 0, 0, 1] },
    { name: 'sixteenth-dotted-eighth',    division: 4, glyph: '♬',       label: '16th + dotted eighth', slots: [1, 1, 0, 0] },
  ];
  assert.deepEqual(PATTERN_PRESETS, expected);
});

// The preset <select> groups its glyphs by division as it walks the roster
// in order, so it depends on divisions never stepping backward.
it('PATTERN_PRESETS divisions are non-decreasing', () => {
  const { PATTERN_PRESETS } = L;
  for (let i = 1; i < PATTERN_PRESETS.length; i++) {
    assert.ok(
      PATTERN_PRESETS[i].division >= PATTERN_PRESETS[i - 1].division,
      PATTERN_PRESETS[i - 1].name + ' -> ' + PATTERN_PRESETS[i].name
    );
  }
});

// Same claim as the accent count in the "sizes the array" test below, but
// checked by name against the four presets that rest on their own first
// slot, rather than by reading `slots[0]` — so a roster edit that changes
// what rests without updating this list is what this test is for.
it('exactly the four rest-first presets produce zero accents; every other preset produces one', () => {
  const { PATTERN_PRESETS, buildPresetLevels, LEVEL_ACCENT } =
    L;
  const zeroAccentNames = new Set([
    'offbeat-eighths', 'triplet-last-two', 'triplet-middle', 'offbeat-sixteenths',
  ]);
  for (const entry of PATTERN_PRESETS) {
    const accents = buildPresetLevels(1, entry).filter((l: number) => l === LEVEL_ACCENT).length;
    assert.equal(accents, zeroAccentNames.has(entry.name) ? 0 : 1, entry.name);
  }
});

it('buildPresetLevels mutes resting slots and accents only the first beat', () => {
  const { buildPresetLevels, presetByName } = L;
  assert.deepEqual(buildPresetLevels(4, presetByName('quarter')), [3, 2, 2, 2]);
  assert.deepEqual(buildPresetLevels(2, presetByName('triplets')), [3, 1, 1, 2, 1, 1]);
  assert.deepEqual(buildPresetLevels(2, presetByName('offbeat-eighths')), [0, 1, 0, 1]);
  assert.deepEqual(buildPresetLevels(2, presetByName('gallop')), [3, 1, 1, 0, 2, 1, 1, 0]);
});

it('buildPresetLevels sizes the array and places at most one accent', () => {
  const { buildPresetLevels, PATTERN_PRESETS } = L;
  for (const entry of PATTERN_PRESETS) {
    const levels = buildPresetLevels(7, entry);
    assert.equal(levels.length, 7 * entry.division, entry.name);
    const accents = levels.filter((l: number) => l === 3).length;
    assert.equal(accents, entry.slots[0] ? 1 : 0, entry.name);
  }
});

it('resizePatternLevels is the identity when nothing changes', () => {
  const { resizePatternLevels } = L;
  const levels = [3, 1, 0, 2, 2, 1];
  assert.deepEqual(resizePatternLevels(levels, 3, 2, 3, 2), levels);
});

it('resizePatternLevels pads new beat rows with a normal downbeat and quiet slots', () => {
  const { resizePatternLevels } = L;
  //  beat 1: accent, quiet     beat 2: muted, muted     beat 3: normal, quiet
  const levels = [3, 1, 0, 0, 2, 1];
  assert.deepEqual(
    resizePatternLevels(levels, 3, 2, 5, 2),
    [3, 1, 0, 0, 2, 1, 2, 1, 2, 1]
  );
});

it('resizePatternLevels pads new subdivision slots with quiet', () => {
  const { resizePatternLevels } = L;
  assert.deepEqual(
    resizePatternLevels([3, 2], 2, 1, 2, 3),
    [3, 1, 1, 2, 1, 1]
  );
});

it('resizePatternLevels truncates on shrink without disturbing survivors', () => {
  const { resizePatternLevels } = L;
  const levels = [3, 1, 0, 2, 1, 0, 2, 1, 0];
  assert.deepEqual(resizePatternLevels(levels, 3, 3, 2, 2), [3, 1, 2, 1]);
});

it('resizePatternLevels fills defaults for a null or short source', () => {
  const { resizePatternLevels } = L;
  assert.deepEqual(resizePatternLevels(null, 0, 0, 2, 2), [3, 1, 2, 1]);
  assert.deepEqual(resizePatternLevels([3], 2, 1, 2, 1), [3, 2]);
});

const PATTERN_DEFAULTS = {
  topBar: { pattern: { beats: 4, division: 1, preset: 'quarter', levels: [3, 2, 2, 2] } },
};

it('parseSavedSettings returns the object or null, never throws', () => {
  const { parseSavedSettings } = L;
  assert.deepEqual(parseSavedSettings('{"a":1}'), { a: 1 });
  assert.equal(parseSavedSettings('not json'), null);
  assert.equal(parseSavedSettings(null), null);
  assert.equal(parseSavedSettings('42'), null);
});

it('normalizePattern clamps and re-sizes the level array to match', () => {
  const { normalizePattern } = L;
  const result = normalizePattern({ beats: 200, division: 0, preset: 'none', levels: [3] });
  assert.equal(result.beats, 64);
  assert.equal(result.division, 1);
  assert.equal(result.levels.length, 64);
  assert.equal(result.levels[0], 3);
  assert.equal(result.levels[1], 2);
});

it('presetForPattern names the output of every preset template', () => {
  const { presetForPattern, buildPresetLevels, PATTERN_PRESETS } =
    L;
  for (const entry of PATTERN_PRESETS) {
    for (const beats of [1, 4, 7]) {
      const pattern = {
        beats: beats,
        division: entry.division,
        levels: buildPresetLevels(beats, entry),
      };
      assert.equal(presetForPattern(pattern), entry.name, entry.name + ' at ' + beats + ' beats');
    }
  }
});

it('presetForPattern calls anything it cannot match custom', () => {
  const { presetForPattern } = L;
  //  division 5 is outside the roster entirely
  assert.equal(presetForPattern({ beats: 4, division: 5, levels: new Array(20).fill(2) }), 'custom');
  //  division 2 is in the roster, but neither eighths nor offbeat eighths
  //  looks like this
  assert.equal(presetForPattern({ beats: 2, division: 2, levels: [3, 1, 2, 0] }), 'custom');
  assert.equal(presetForPattern({ beats: 2, division: 2, levels: [] }), 'custom');
  assert.equal(presetForPattern(null), 'custom');
});

it('normalizePattern fills a preset name when one is missing', () => {
  const { normalizePattern } = L;
  assert.equal(normalizePattern({ beats: 4, division: 3, levels: [] }).preset, 'triplets');
  assert.equal(normalizePattern({ beats: 4, division: 7, levels: [] }).preset, 'custom');
});

it('normalizePattern rewrites a saved preset name that left the roster', () => {
  const { normalizePattern } = L;
  //  'none' is what every pre-roster save carries; it is now called 'quarter'
  assert.equal(normalizePattern({ beats: 4, division: 1, preset: 'none', levels: [3, 2, 2, 2] }).preset, 'quarter');
  assert.equal(normalizePattern({ beats: 2, division: 2, preset: 'garbage', levels: [3, 1, 2, 1] }).preset, 'eighths');
  assert.equal(normalizePattern({ beats: 2, division: 2, preset: 'garbage', levels: [3, 1, 2, 0] }).preset, 'custom');
});

it('normalizePattern keeps a preset name that is still in the roster', () => {
  const { normalizePattern } = L;
  assert.equal(normalizePattern({ beats: 3, division: 2, preset: 'eighths', levels: [3, 0, 2, 1, 2, 1] }).preset, 'eighths');
  assert.equal(normalizePattern({ beats: 2, division: 2, preset: 'custom', levels: [3, 1, 2, 1] }).preset, 'custom');
});

it('migrateLegacyPattern returns the default for null or junk input', () => {
  const { migrateLegacyPattern } = L;
  assert.deepEqual(migrateLegacyPattern(null, PATTERN_DEFAULTS), PATTERN_DEFAULTS.topBar.pattern);
  assert.deepEqual(migrateLegacyPattern(42, PATTERN_DEFAULTS), PATTERN_DEFAULTS.topBar.pattern);
  assert.deepEqual(migrateLegacyPattern({}, PATTERN_DEFAULTS), PATTERN_DEFAULTS.topBar.pattern);
});

it('migrateLegacyPattern passes an already-migrated save through untouched', () => {
  const { migrateLegacyPattern } = L;
  const saved = { topBar: { pattern: { beats: 3, division: 2, preset: 'eighths', levels: [3, 0, 2, 1, 2, 1] } } };
  assert.deepEqual(migrateLegacyPattern(saved, PATTERN_DEFAULTS), saved.topBar.pattern);
});

it('migrateLegacyPattern maps each legacy subdivision name to a division', () => {
  const { migrateLegacyPattern } = L;
  // Keys are the literal strings an old save's topBar.subdivision could hold.
  // 'none' resolves to division 1 because it's an explicit key in
  // LEGACY_SUBDIVISION_DIVISIONS, not a roster-miss fallback; presetForPattern
  // still names division 1's rebuilt levels 'quarter' — the roster's
  // replacement for the old 'none' — not the legacy string itself.
  const cases = {
    none: { division: 1, preset: 'quarter' },
    eighths: { division: 2, preset: 'eighths' },
    triplets: { division: 3, preset: 'triplets' },
    sixteenths: { division: 4, preset: 'sixteenths' },
  };
  for (const [name, expected] of Object.entries(cases)) {
    const saved = {
      topBar: { subdivision: name },
      metronome: { timeSigNum: 4, accentPattern: [true, false, false, false] },
    };
    const result = migrateLegacyPattern(saved, PATTERN_DEFAULTS);
    assert.equal(result.division, expected.division);
    assert.equal(result.preset, expected.preset);
    assert.equal(result.levels.length, 4 * expected.division);
  }
});

it('migrateLegacyPattern carries the metronome beats and accents across', () => {
  const { migrateLegacyPattern } = L;
  const saved = {
    topBar: { subdivision: 'eighths' },
    metronome: { timeSigNum: 3, accentPattern: [true, false, true] },
    ramp: { timeSigNum: 7, accentPattern: [true, true, true, true, true, true, true] },
  };
  const result = migrateLegacyPattern(saved, PATTERN_DEFAULTS);
  assert.equal(result.beats, 3);
  //  beat 1 accented, beat 2 normal, beat 3 accented; every off-slot quiet
  assert.deepEqual(result.levels, [3, 1, 2, 1, 3, 1]);
  //  beat 3 is accented too, which no eighths template produces
  assert.equal(result.preset, 'custom');
});

it('migrateLegacyPattern falls back when the metronome section is missing', () => {
  const { migrateLegacyPattern } = L;
  const result = migrateLegacyPattern({ topBar: { subdivision: 'triplets' } }, PATTERN_DEFAULTS);
  assert.equal(result.beats, 4);
  assert.equal(result.division, 3);
  assert.equal(result.levels.length, 12);
});

it('migrateLegacyPattern reads legacy names through its own map, not the roster', () => {
  const { migrateLegacyPattern } = L;
  //  'triplet-outer' and 'gallop' are both roster names but were never
  //  Subdivision <select> values, so migration must not resolve either
  //  through the roster — both fall back to division 1. Each is chosen
  //  because the old roster-reading implementation would have returned a
  //  different division for it (3 and 4, respectively), so a regression
  //  back to reading the roster would fail these assertions.
  const saved = {
    topBar: { subdivision: 'triplet-outer' },
    metronome: { timeSigNum: 4, accentPattern: [true, false, false, false] },
  };
  assert.equal(migrateLegacyPattern(saved, PATTERN_DEFAULTS).division, 1);
  const other = {
    topBar: { subdivision: 'gallop' },
    metronome: { timeSigNum: 4, accentPattern: [true, false, false, false] },
  };
  assert.equal(migrateLegacyPattern(other, PATTERN_DEFAULTS).division, 1);
});

it('LEGACY_SUBDIVISION_DIVISIONS holds exactly the four retired values', () => {
  const { LEGACY_SUBDIVISION_DIVISIONS } = L;
  assert.deepEqual(LEGACY_SUBDIVISION_DIVISIONS, { none: 1, eighths: 2, triplets: 3, sixteenths: 4 });
  assert.equal(Object.isFrozen(LEGACY_SUBDIVISION_DIVISIONS), true);
});

function entry(time: number, slotIndex: number, runId: number, generation: number) {
  return { time: time, slotIndex: slotIndex, runId: runId, generation: generation };
}

it('findPlayheadEntry returns the newest entry already in the past', () => {
  const { findPlayheadEntry } = L;
  const ring = [entry(1.0, 0, 1, 1), entry(1.5, 1, 1, 1), entry(2.0, 2, 1, 1)];
  assert.equal(findPlayheadEntry(ring, 1.7, 1, 1).slotIndex, 1);
  assert.equal(findPlayheadEntry(ring, 9.0, 1, 1).slotIndex, 2);
});

it('findPlayheadEntry returns null when every entry is still in the future', () => {
  const { findPlayheadEntry } = L;
  const ring = [entry(5.0, 0, 1, 1), entry(5.5, 1, 1, 1)];
  assert.equal(findPlayheadEntry(ring, 1.0, 1, 1), null);
});

it('findPlayheadEntry ignores entries from a previous playback run', () => {
  const { findPlayheadEntry } = L;
  const ring = [entry(1.0, 7, 1, 1), entry(1.5, 2, 2, 1)];
  assert.equal(findPlayheadEntry(ring, 9.0, 2, 1).slotIndex, 2);
  assert.equal(findPlayheadEntry(ring, 1.2, 2, 1), null);
});

it('findPlayheadEntry ignores entries from a stale pattern generation', () => {
  const { findPlayheadEntry } = L;
  const ring = [entry(1.0, 40, 1, 1), entry(1.5, 3, 1, 2)];
  assert.equal(findPlayheadEntry(ring, 9.0, 1, 2).slotIndex, 3);
  assert.equal(findPlayheadEntry(ring, 1.2, 1, 2), null);
});

it('findPlayheadEntry survives empty slots, an empty ring and junk input', () => {
  const { findPlayheadEntry } = L;
  assert.equal(findPlayheadEntry([null, null], 1.0, 1, 1), null);
  assert.equal(findPlayheadEntry([], 1.0, 1, 1), null);
  assert.equal(findPlayheadEntry(null, 1.0, 1, 1), null);
});

it('findPlayheadEntry reads a wrapped ring by time, not by position', () => {
  const { findPlayheadEntry } = L;
  //  Newest write landed at index 0 after wrapping past the end.
  const ring = [entry(3.0, 3, 1, 1), entry(1.0, 1, 1, 1), entry(2.0, 2, 1, 1)];
  assert.equal(findPlayheadEntry(ring, 3.5, 1, 1).slotIndex, 3);
  assert.equal(findPlayheadEntry(ring, 2.5, 1, 1).slotIndex, 2);
});

it('patternVerticalNeighbor jumps one wrapped line and keeps the slot column', () => {
  const { patternVerticalNeighbor } = L;
  // beats=4, division=4, two beat blocks per visual line:
  //   1 [0..3]   2 [4..7]
  //   3 [8..11]  4 [12..15]
  assert.equal(patternVerticalNeighbor(0, 4, 4, 2, 1), 8);
  assert.equal(patternVerticalNeighbor(6, 4, 4, 2, 1), 14);
  assert.equal(patternVerticalNeighbor(14, 4, 4, 2, -1), 6);
  assert.equal(patternVerticalNeighbor(11, 4, 4, 2, -1), 3);
});

it('patternVerticalNeighbor stays put when the target line does not exist', () => {
  const { patternVerticalNeighbor } = L;
  assert.equal(patternVerticalNeighbor(0, 4, 4, 2, -1), 0);
  assert.equal(patternVerticalNeighbor(13, 4, 4, 2, 1), 13);
  // beats=5, beatsPerLine=2 leaves a partial last line holding only beat 5.
  // Beat 3 has a neighbour below it; beat 4 does not.
  assert.equal(patternVerticalNeighbor(9, 4, 5, 2, 1), 17);
  assert.equal(patternVerticalNeighbor(13, 4, 5, 2, 1), 13);
});

it('patternVerticalNeighbor degenerates to one beat when a line holds one block', () => {
  const { patternVerticalNeighbor } = L;
  assert.equal(patternVerticalNeighbor(2, 4, 4, 1, 1), 6);
  assert.equal(patternVerticalNeighbor(6, 4, 4, 1, -1), 2);
});

it('patternVerticalNeighbor treats a junk line count as a single block', () => {
  const { patternVerticalNeighbor } = L;
  assert.equal(patternVerticalNeighbor(2, 4, 4, 0, 1), 6);
  assert.equal(patternVerticalNeighbor(2, 4, 4, NaN, 1), 6);
});
