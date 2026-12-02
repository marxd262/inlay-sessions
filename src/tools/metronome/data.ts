// Inlay Metronome's part of the stored state: its settings only (no rows). Limits are the old app's.
import type { ToolData } from "../../shell/types";
import { clampBpm, clampBpmPercent, clampCountIn, clampPositiveInt, LEVEL_ACCENT, LEVEL_NORMAL, normalizePattern, type Pattern } from "./core/logic";

export type Sound = "click" | "beep" | "wood";
export type Mode = "metronom" | "ramp" | "practice";
export type MetronomeState = {
  sound: Sound;
  volume: number;
  countInBeats: number;
  pattern: Pattern;
  patternEditorOpen: boolean;
  metronome: { bpm: number; percent: number };
  ramp: { startBpm: number; stopBpm: number; scaleMode: "percent" | "fixed"; scaleAmount: number; stepBars: number };
  practice: { baseBpm: number; deltaPercent: number; barsPerPhase: number; breakBeats: number };
  /** The mode last started; the start page's tile goes on there. null: never played. */
  lastMode: Mode | null;
};

export const defaultState = (): MetronomeState => ({
  sound: "click",
  volume: 80,
  countInBeats: 0,
  pattern: { beats: 4, division: 1, preset: "quarter", levels: [LEVEL_ACCENT, LEVEL_NORMAL, LEVEL_NORMAL, LEVEL_NORMAL] },
  patternEditorOpen: true,
  metronome: { bpm: 120, percent: 100 },
  ramp: { startBpm: 80, stopBpm: 140, scaleMode: "percent", scaleAmount: 2, stepBars: 4 },
  practice: { baseBpm: 120, deltaPercent: 50, barsPerPhase: 1, breakBeats: 4 },
  lastMode: null,
});

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const has = (o: Record<string, unknown>, k: string) => o[k] !== undefined && o[k] !== null && o[k] !== "";
/** Bars and break beats: positive whole numbers, at most 64 (a longer phase is no practice). */
const upTo64 = (v: unknown, d: number) => Math.min(64, clampPositiveInt(v, d));

/** Untrusted input (stored, imported, the old app's save) → state, field by field. */
export function normalizeState(raw: unknown): MetronomeState | { error: string } {
  if (!isObj(raw)) return { error: "notAnObject" };
  const d = defaultState();
  const m = isObj(raw.metronome) ? raw.metronome : {}, r = isObj(raw.ramp) ? raw.ramp : {}, p = isObj(raw.practice) ? raw.practice : {};
  const volume = Math.round(Number(raw.volume));
  const scale = Math.round(Number(r.scaleAmount) * 10) / 10;
  const delta = Math.round(Number(p.deltaPercent));
  return {
    sound: raw.sound === "beep" || raw.sound === "wood" ? raw.sound : "click",
    volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : d.volume,
    countInBeats: clampCountIn(raw.countInBeats ?? null, d.countInBeats),
    pattern: isObj(raw.pattern) ? normalizePattern(raw.pattern) : d.pattern,
    patternEditorOpen: typeof raw.patternEditorOpen === "boolean" ? raw.patternEditorOpen : d.patternEditorOpen,
    metronome: { bpm: has(m, "bpm") ? clampBpm(m.bpm) : d.metronome.bpm, percent: has(m, "percent") ? clampBpmPercent(m.percent) : d.metronome.percent },
    ramp: {
      startBpm: has(r, "startBpm") && Number.isFinite(Number(r.startBpm)) ? clampBpm(r.startBpm) : d.ramp.startBpm,
      stopBpm: has(r, "stopBpm") && Number.isFinite(Number(r.stopBpm)) ? clampBpm(r.stopBpm) : d.ramp.stopBpm,
      scaleMode: r.scaleMode === "fixed" ? "fixed" : "percent",
      scaleAmount: Number.isFinite(scale) && scale > 0 ? Math.min(100, scale) : d.ramp.scaleAmount,
      stepBars: upTo64(r.stepBars, d.ramp.stepBars),
    },
    practice: {
      baseBpm: has(p, "baseBpm") && Number.isFinite(Number(p.baseBpm)) ? clampBpm(p.baseBpm) : d.practice.baseBpm,
      deltaPercent: Number.isFinite(delta) ? Math.min(90, Math.max(10, delta)) : d.practice.deltaPercent,
      barsPerPhase: upTo64(p.barsPerPhase, d.practice.barsPerPhase),
      breakBeats: upTo64(p.breakBeats, d.practice.breakBeats),
    },
    lastMode: raw.lastMode === "metronom" || raw.lastMode === "ramp" || raw.lastMode === "practice" ? raw.lastMode : null,
  };
}

export const metronomeData: ToolData<MetronomeState> = {
  defaults: defaultState,
  normalize: normalizeState,
  serialize: (st) => st,
  idb: {
    stores: [],
    kv: (st) => ({ settings: st }),
    load: (kv) => {
      if (kv.settings === undefined) return null;
      const st = normalizeState(kv.settings);
      return "error" in st ? null : st;
    },
    write: () => false,
    forget() {},
  },
};
