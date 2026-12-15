// Inlay Timing Coach's part of the stored state: its settings as a value, every round as a row (appended, never
// rewritten). Input device and calibration belong to the frame (shared.settings).
import type { IdbAdapter, ToolData } from "../../shell/types";
import { BPM, clampBpm, EXERCISES, type ExId, type Input } from "./core/plan";
import type { Ref } from "./core/score";

export type Run = { ts: number; ex: ExId; bpm: number; input: Input; offs: (number | null)[]; ref: Ref | null; ownRef: boolean; pass: boolean | null };
export type TimingSettings = { input: Input; bpm: number; inARow: Record<string, boolean> };
export type TimingState = { settings: TimingSettings; runs: Run[] };

const INPUTS: Input[] = ["guitar", "mouse", "keys"];
export const defaultState = (): TimingState => ({ settings: { input: "mouse", bpm: BPM.default, inARow: {} }, runs: [] });

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isInput = (v: unknown): v is Input => INPUTS.includes(v as Input);

/** One stored round, field by field; null without what makes it a round (time, exercise, tempo, input, offsets). */
function runOf(raw: unknown): Run | null {
  if (!isObj(raw) || !fin(raw.ts) || !Object.hasOwn(EXERCISES, raw.ex) || !fin(raw.bpm) || !isInput(raw.input) || !Array.isArray(raw.offs)) return null;
  const ref = isObj(raw.ref) && fin(raw.ref.mean) && fin(raw.ref.sd) ? { mean: raw.ref.mean, sd: raw.ref.sd } : null;
  return {
    ts: raw.ts,
    ex: raw.ex as ExId,
    bpm: clampBpm(raw.bpm),
    input: raw.input,
    offs: raw.offs.map((o: unknown) => (fin(o) ? Math.round(o * 10) / 10 : null)),
    ref,
    ownRef: raw.ownRef === true,
    pass: typeof raw.pass === "boolean" ? raw.pass : null,
  };
}

/** Untrusted input (stored, imported) → state, field by field. */
export function normalizeState(raw: unknown): TimingState | { error: string } {
  if (!isObj(raw)) return { error: "notAnObject" };
  const s = isObj(raw.settings) ? raw.settings : {}, d = defaultState().settings;
  return {
    settings: {
      input: isInput(s.input) ? s.input : d.input,
      bpm: fin(s.bpm) && s.bpm >= BPM.min && s.bpm <= BPM.max ? Math.round(s.bpm) : d.bpm,
      inARow: Object.fromEntries(Object.entries(isObj(s.inARow) ? s.inARow : {}).filter(([, v]) => typeof v === "boolean")) as Record<string, boolean>,
    },
    runs: (Array.isArray(raw.runs) ? raw.runs : []).map(runOf).filter((r): r is Run => r !== null),
  };
}

function runsAdapter(): IdbAdapter<TimingState> {
  let saved = 0; // rounds already stored
  let staged: number | null = null; // written, not yet committed
  return {
    stores: [{ name: "runs", indexes: ["ts"] }],
    kv: (st) => ({ settings: st.settings }),
    load(kv, rows) {
      if (!kv.settings) return null;
      const st = normalizeState({ settings: kv.settings, runs: (rows.runs ?? []).map(({ id: _id, ...r }) => r) });
      if ("error" in st) return null;
      saved = st.runs.length;
      return st;
    },
    write(st, w) {
      const fresh = st.runs.slice(saved);
      for (const r of fresh) w.add("runs", r);
      staged = st.runs.length;
      return fresh.length > 0;
    },
    committed() {
      if (staged !== null) saved = staged;
      staged = null;
    },
    forget() {
      saved = 0;
      staged = null;
    },
  };
}

export const timingData: ToolData<TimingState> = {
  defaults: defaultState,
  normalize: normalizeState,
  serialize: (st) => st,
  growth(st, from) {
    if (!st.runs.length) return 0;
    const perRun = JSON.stringify(st.runs).length / st.runs.length;
    return st.runs.filter((r) => r.ts >= from).length * perRun;
  },
  idb: runsAdapter(),
};
