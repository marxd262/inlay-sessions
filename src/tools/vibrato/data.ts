// Inlay Vibrato Coach's part of the stored state: its settings as a value, every run as a row (appended, never
// rewritten). Device and calibration belong to the frame (shared.settings).
import type { IdbAdapter, ToolData } from "../../shell/types";
import { P } from "../../shared/measure/params";

export type StoredNote = { slot: number; label?: string; note: string; found: boolean; values: Record<string, number | string | boolean | null>; failed: string[] };
export type StoredAttempt = { ts: number; ex: string; bpm: number; pass: boolean; issue: string | null; notes: StoredNote[] };
export type VibratoSettings = {
  /** Per exercise: count passes in a row (true) or in total (false); default from the exercise config. */
  inARow: Record<string, boolean>;
  nearMissMargin: number;
  tuningTolCents: number;
};
export type VibratoState = { settings: VibratoSettings; attempts: StoredAttempt[] };

export const defaultState = (): VibratoState => ({
  settings: { inARow: {}, nearMissMargin: P.nearMissMargin.value, tuningTolCents: P.tuningTolCents.value },
  attempts: [],
});

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi ? v : d);
const VALUE = (v: unknown) => v === null || typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));

/** One stored note of a run, field by field (pages print every field: a wrong type must not reach them). */
function noteOf(raw: unknown): StoredNote | null {
  if (!isObj(raw)) return null;
  return {
    slot: num(raw.slot, 0, 1e4, 0),
    ...(typeof raw.label === "string" && { label: raw.label }),
    note: typeof raw.note === "string" ? raw.note : "",
    found: raw.found === true,
    values: Object.fromEntries(Object.entries(isObj(raw.values) ? raw.values : {}).filter(([, v]) => VALUE(v))) as StoredNote["values"],
    failed: (Array.isArray(raw.failed) ? raw.failed : []).filter((f): f is string => typeof f === "string"),
  };
}

/** One run, field by field; null without the parts that make it a run (time, exercise, result). */
function attemptOf(raw: unknown): StoredAttempt | null {
  if (!isObj(raw) || typeof raw.ts !== "number" || !Number.isFinite(raw.ts) || typeof raw.ex !== "string" || typeof raw.pass !== "boolean") return null;
  return {
    ts: raw.ts,
    ex: raw.ex,
    bpm: num(raw.bpm, 1, 400, 60),
    pass: raw.pass,
    issue: typeof raw.issue === "string" ? raw.issue : null,
    notes: (Array.isArray(raw.notes) ? raw.notes : []).map(noteOf).filter((n): n is StoredNote => n !== null),
  };
}

/** Untrusted input (stored, imported) → state, field by field (as the Vibrato Coach's normalize). */
export function normalizeState(raw: unknown): VibratoState | { error: string } {
  if (!isObj(raw)) return { error: "notAnObject" };
  const s = isObj(raw.settings) ? raw.settings : {}, d = defaultState().settings;
  return {
    settings: {
      inARow: Object.fromEntries(Object.entries(isObj(s.inARow) ? s.inARow : {}).filter(([, v]) => typeof v === "boolean")) as Record<string, boolean>,
      nearMissMargin: num(s.nearMissMargin, 0, 1, d.nearMissMargin),
      tuningTolCents: num(s.tuningTolCents, 0, 50, d.tuningTolCents),
    },
    attempts: (Array.isArray(raw.attempts) ? raw.attempts : []).map(attemptOf).filter((x): x is StoredAttempt => x !== null),
  };
}

function attemptsAdapter(): IdbAdapter<VibratoState> {
  let saved = 0; // runs already stored
  let staged: number | null = null; // written, not yet committed
  return {
    stores: [{ name: "attempts", indexes: ["ts"] }],
    kv: (st) => ({ settings: st.settings }),
    load(kv, rows) {
      if (!kv.settings) return null;
      const st = normalizeState({ settings: kv.settings, attempts: (rows.attempts ?? []).map(({ id: _id, ...a }) => a) });
      if ("error" in st) return null;
      saved = st.attempts.length;
      return st;
    },
    write(st, w) {
      const fresh = st.attempts.slice(saved);
      for (const a of fresh) w.add("attempts", a);
      staged = st.attempts.length;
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

export const vibratoData: ToolData<VibratoState> = {
  defaults: defaultState,
  normalize: normalizeState,
  serialize: (st) => st,
  growth(st, from) {
    if (!st.attempts.length) return 0;
    const perRun = JSON.stringify(st.attempts).length / st.attempts.length;
    return st.attempts.filter((a) => a.ts >= from).length * perRun;
  },
  idb: attemptsAdapter(),
};
