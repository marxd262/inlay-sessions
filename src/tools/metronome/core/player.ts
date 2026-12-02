// Playing the metronome, without the DOM: the old app's startPlayback/scheduleBeat/scheduleCountInBeat/stopPlayback on
// the shared click engine. Each beat is reported to the page at the moment it sounds; the grid's playhead asks
// slotAt(now). The reasoning comments are the original's.
import { schedule, voice } from "../../../shared/clicks/engine";
import type { MetronomeState, Mode } from "../data";
import {
  advanceRampRuntime, barsToBeats, beatIntervalSeconds, bpmForPhase, buildPracticePhaseSequence, clampBpm, clampCountIn,
  computeEffectiveBpm, computeSlowBpm, type Direction, findPlayheadEntry, inferRampDirection, LEVEL_MUTED, LEVEL_NORMAL,
  levelGainFactor, levelIsAccent, type Phase, type PlayheadEntry, patternLevelAt, patternSlotIndex, practicePhasePosition,
  practiceSegmentIndex, type RampRuntime, slotIntervalSeconds,
} from "./logic";

/** What the page shows for one beat, at the moment it sounds. dot/dots: the beat-dot row (the bar, or in practice the phase). */
export type BeatView = {
  kind: "countin" | "beat";
  dot: number;
  dots: number;
  accent: boolean;
  bpm: number;
  /** Count-in beats still to come, this one included. */
  countIn?: number;
  ramp?: { currentBpm: number; direction: Direction };
  /** 0 slow, 1 break, 2 fast, 3 break. */
  practiceSegment?: number;
};

const START_OFFSET_SEC = 0.05;
const CLICK = { durSec: 0.05, attackSec: 0.001, stopSec: 0.06 };
const PITCH = { click: [1000, 1500], beep: [1200, 1800], wood: [500, 900] } as const;
const PLAYHEAD_RING = 256;

export function createPlayer(o: {
  ctx: () => AudioContext | null;
  state: () => MetronomeState;
  mode: Mode;
  onBeat: (b: BeatView) => void;
  /** The browser refused to start audio (resume rejected). */
  onBlocked?: () => void;
}) {
  let ctx: AudioContext | null = null;
  let playing = false, runId = 0, generation = 0;
  let nextNoteTime = 0, beatIndexInBar = 0, countInRemaining = 0, countInTotal = 0;
  let ramp: RampRuntime | null = null;
  let practice: { sequence: Phase[]; beatsPerPhase: number; breakBeats: number; index: number } | null = null;
  let scheduler: { stop(): void } | null = null;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  /** Clicks scheduled but not yet over: stop silences them (a slow beat schedules all its slots at once). */
  const sounding = new Set<OscillatorNode>();
  let ring: (PlayheadEntry | null)[] = new Array(PLAYHEAD_RING).fill(null), ringAt = 0;

  const st = () => o.state();
  const push = (time: number, slot: number) => {
    ring[ringAt] = { time, slot, runId, generation };
    ringAt = (ringAt + 1) % PLAYHEAD_RING;
  };
  // past: its time is gone (the page hung); it is skipped instead of sounding with the others at once
  const past = (time: number) => time < ctx!.currentTime;
  const click = (time: number, level: number) => {
    if (past(time)) return;
    const s = st(), [plain, accent] = PITCH[s.sound];
    const osc = voice(ctx!, time, { ...CLICK, hz: levelIsAccent(level) ? accent : plain, gain: (s.volume / 100) * levelGainFactor(level), type: s.sound === "wood" ? "triangle" : "sine" });
    sounding.add(osc);
    osc.onended = () => sounding.delete(osc);
  };
  /** Runs `show` when audio reaches `time`, unless playback stopped or restarted meanwhile. */
  const at = (time: number, show: () => void) => {
    const id = runId;
    const tm = setTimeout(() => {
      timers.delete(tm);
      if (playing && id === runId) show();
    }, Math.max(0, (time - ctx!.currentTime) * 1000));
    timers.add(tm);
  };

  function modeBpm(): number {
    const s = st();
    if (o.mode === "ramp") return ramp!.currentBpm;
    if (o.mode === "practice") return bpmForPhase(practice!.sequence[practice!.index], s.practice.baseBpm, computeSlowBpm(s.practice.baseBpm, s.practice.deltaPercent));
    return computeEffectiveBpm(s.metronome.bpm, s.metronome.percent);
  }

  // One count-in beat: a single normal-level click on the beat, the pattern ignored (like a practice break), at the
  // tempo of the first real beat. It advances nothing — no bar position, no ramp step, no practice phase — so the run
  // begins exactly where it would have with no count-in.
  function countInBeat(time: number, bpm: number) {
    const remaining = countInRemaining, dot = countInTotal - remaining, dots = countInTotal;
    push(time, -1); // no slot lights while the pattern is not playing
    click(time, LEVEL_NORMAL);
    if (!past(time)) at(time, () => o.onBeat({ kind: "countin", dot, dots, accent: false, bpm, countIn: remaining }));
    countInRemaining--;
    nextNoteTime = time + beatIntervalSeconds(bpm);
  }

  function beat(time: number) {
    const bpm = modeBpm();
    if (countInRemaining > 0) return countInBeat(time, bpm);
    const s = st(), pattern = s.pattern, division = pattern.division, beatIndex = beatIndexInBar;
    const isBreak = !!practice && practice.sequence[practice.index] === "break";
    const slotInterval = slotIntervalSeconds(bpm, division);
    let beatLevel = LEVEL_NORMAL;
    for (let k = 0; k < division; k++) {
      // A practice break ignores the pattern entirely: one normal click on the beat, nothing in between, so a break
      // is audibly flat against a phase.
      const level = isBreak ? (k === 0 ? LEVEL_NORMAL : LEVEL_MUTED) : patternLevelAt(pattern, beatIndex, k);
      if (k === 0) beatLevel = level;
      push(time + slotInterval * k, isBreak ? -1 : patternSlotIndex(beatIndex, k, division));
      if (level !== LEVEL_MUTED) click(time + slotInterval * k, level);
    }
    const view: BeatView = { kind: "beat", dot: beatIndex, dots: pattern.beats, accent: levelIsAccent(beatLevel), bpm };
    if (ramp) view.ramp = { currentBpm: ramp.currentBpm, direction: ramp.direction };
    if (practice) {
      view.practiceSegment = practiceSegmentIndex(practice.index, practice.beatsPerPhase, practice.breakBeats);
      view.dot = practicePhasePosition(practice.index, practice.beatsPerPhase, practice.breakBeats);
      view.dots = isBreak ? practice.breakBeats : practice.beatsPerPhase;
    }
    if (!past(time)) at(time, () => o.onBeat(view));
    // A practice break does not consume a bar position: freezing the counter across the break resumes the next phase
    // where the previous one ended, and since a phase is always a whole number of bars, that is the top of the bar.
    if (!isBreak) beatIndexInBar = (beatIndexInBar + 1) % pattern.beats;
    if (ramp) ramp = advanceRampRuntime(ramp, s.ramp, barsToBeats(s.ramp.stepBars, pattern.beats));
    else if (practice) practice.index = (practice.index + 1) % practice.sequence.length;
    nextNoteTime = time + beatIntervalSeconds(bpm);
  }

  function stop() {
    if (!playing) return;
    playing = false;
    scheduler?.stop();
    scheduler = null;
    for (const tm of timers) clearTimeout(tm);
    timers.clear();
    for (const osc of sounding) osc.stop();
    sounding.clear();
    ring = new Array(PLAYHEAD_RING).fill(null);
    countInRemaining = 0;
    ramp = practice = null;
  }

  return {
    /** false: no audio here. */
    start(): boolean {
      if (playing) return true;
      ctx = o.ctx();
      if (!ctx) return false;
      if (ctx.state === "suspended") ctx.resume().catch(() => (stop(), o.onBlocked?.()));
      const s = st();
      playing = true;
      runId++;
      ring = new Array(PLAYHEAD_RING).fill(null);
      beatIndexInBar = 0;
      nextNoteTime = ctx.currentTime + START_OFFSET_SEC;
      countInTotal = countInRemaining = clampCountIn(s.countInBeats, 0);
      ramp = o.mode === "ramp" ? { currentBpm: clampBpm(s.ramp.startBpm), direction: inferRampDirection(s.ramp.startBpm, s.ramp.stopBpm), beatsIntoStep: 0 } : null;
      if (o.mode === "practice") {
        const beatsPerPhase = barsToBeats(s.practice.barsPerPhase, s.pattern.beats);
        practice = { sequence: buildPracticePhaseSequence(beatsPerPhase, s.practice.breakBeats), beatsPerPhase, breakBeats: s.practice.breakBeats, index: 0 };
      } else practice = null;
      scheduler = schedule(ctx, () => (playing ? { t: nextNoteTime } : null), (e) => beat(e.t));
      return true;
    },
    stop,
    playing: () => playing,
    /** The pattern slot sounding at `now` (AudioContext time); -1 between runs, in breaks and count-ins. */
    slotAt(now: number): number {
      return playing ? (findPlayheadEntry(ring, now, runId, generation)?.slot ?? -1) : -1;
    },
    /** The grid was resized: highlights from before must not survive. */
    patternChanged() {
      generation++;
    },
    /** The run's count-in, so the page can show its countdown before the first beat sounds. */
    countIn: () => countInTotal,
  };
}
