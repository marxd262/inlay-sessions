import { CARD_KINDS, type CardKind, type Direction, unlockOrder } from "./cards";
import { GUITAR_6_STD, type Instrument, INSTRUMENTS } from "../../../shared/instrument";
import type { Attempt, CardStats } from "./stats";
import { initialUnlocked, type Unlocked } from "./unlock";

export type DrillSettings = {
  step: 1 | 2 | 3 | 4 | 5 | 6;
  bpm: number;
  stringOrder: "original" | "random";
  auto: boolean;
  autoCycles: number;
  autoSeconds: number;
  /** Step 1 with a metronome (otherwise own tempo). */
  step1Metronome: boolean;
};
export type AutoNext = { on: boolean; okMs: number; badMs: number };

export type Settings = {
  targetMs: Record<Direction, number> & { guitar: number };
  cardTypes: CardKind[]; // what is asked; at least one
  weakN: number;
  instrumentId: string;
  /** Which input answers in Karten and Weak Spots. */
  answerInput: "keyboard" | "guitar";
  /** Auto-advance after the evaluation, per input: on/off and the wait after a right/wrong answer. */
  autoNextBy: Record<"keyboard" | "guitar", AutoNext>;
  /** Karten and Weak Spots play the note of the place on answers (keyboard input only). */
  sound: boolean;
  drill: DrillSettings;
  /** Audio input for the guitar test page (and later the guitar switch). channel is 1-based. */
  input: { deviceId: string | null; deviceLabel: string | null; channel: number; gateDb: number };
};
/** Inlay Notes' own part of the stored state; language, design, practice time and backups belong to the shell. */
export type AppState = {
  version: 2;
  settings: Settings;
  unlocked: Record<string, Unlocked>;
  cards: Record<string, CardStats>;
};

/** Where NoteLearner kept its state in localStorage; read only, to carry it over once. */
export const STORAGE_KEY = "notelearner.v1";

export function defaultState(): AppState {
  return {
    version: 2,
    settings: {
      targetMs: { pos2name: 3000, name2pos: 3000, guitar: 5000 },
      cardTypes: ["pos2name", "name2pos"],
      weakN: 10,
      instrumentId: GUITAR_6_STD.id,
      answerInput: "keyboard",
      autoNextBy: { keyboard: { on: false, okMs: 800, badMs: 1500 }, guitar: { on: true, okMs: 1500, badMs: 4000 } },
      sound: true,
      drill: { step: 1, bpm: 40, stringOrder: "original", auto: false, autoCycles: 3, autoSeconds: 30, step1Metronome: false },
      input: { deviceId: null, deviceLabel: null, channel: 1, gateDb: -50 },
    },
    unlocked: { [GUITAR_6_STD.id]: initialUnlocked(GUITAR_6_STD) },
    cards: {},
  };
}

const isObj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
/** One input's auto-advance; times 0.5–10 s. def.on carries an old settings.autoNext. */
function autoNextOf(v: unknown, def: AutoNext): AutoNext {
  const o = isObj(v) ? v : {};
  return {
    on: typeof o.on === "boolean" ? o.on : def.on,
    okMs: Math.round(num(o.okMs, def.okMs, 500, 10_000)),
    badMs: Math.round(num(o.badMs, def.badMs, 500, 10_000)),
  };
}
const num = (v: unknown, def: number, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const oneOf = <T>(v: unknown, opts: readonly T[], def: T): T => (opts.includes(v as T) ? (v as T) : def);
const intArray = (v: unknown) => Array.isArray(v) && v.every((x) => Number.isInteger(x));

/** cardTypes, or the older single "directions" setting it replaced. */
function cardTypesOf(s: Record<string, any>, def: CardKind[]): CardKind[] {
  const raw: unknown[] = Array.isArray(s.cardTypes)
    ? s.cardTypes
    : s.directions === "both" ? ["pos2name", "name2pos"] : s.directions ? [s.directions] : [];
  const kinds = CARD_KINDS.filter((k) => raw.includes(k));
  return kinds.length ? kinds : [...def];
}

/** Validate untrusted JSON (storage or import) and fill missing settings with defaults. */
export function normalizeState(raw: unknown): AppState | { error: string } {
  if (!isObj(raw) || (raw.version !== 1 && raw.version !== 2)) return { error: "badVersion" };
  if (!isObj(raw.settings) || !isObj(raw.unlocked) || !isObj(raw.cards))
    return { error: "missingParts" };
  const d = defaultState().settings;
  const s = raw.settings;
  const t = isObj(s.targetMs) ? s.targetMs : {};
  const dr = isObj(s.drill) ? s.drill : {};
  const inp = isObj(s.input) ? s.input : {};
  const settings: Settings = {
    targetMs: {
      pos2name: num(t.pos2name, d.targetMs.pos2name, 100, 30_000),
      name2pos: num(t.name2pos, d.targetMs.name2pos, 100, 30_000),
      guitar: num(t.guitar, d.targetMs.guitar, 100, 30_000),
    },
    cardTypes: cardTypesOf(s, d.cardTypes),
    weakN: Math.round(num(s.weakN, d.weakN, 5, 1000)),
    instrumentId: oneOf(s.instrumentId, INSTRUMENTS.map((i) => i.id), d.instrumentId),
    answerInput: oneOf(s.answerInput, ["keyboard", "guitar"] as const, d.answerInput),
    autoNextBy: {
      keyboard: autoNextOf(isObj(s.autoNextBy) ? s.autoNextBy.keyboard : undefined, { ...d.autoNextBy.keyboard, on: s.autoNext === true }),
      guitar: autoNextOf(isObj(s.autoNextBy) ? s.autoNextBy.guitar : undefined, d.autoNextBy.guitar),
    },
    sound: typeof s.sound === "boolean" ? s.sound : d.sound,
    drill: {
      step: oneOf(dr.step, [1, 2, 3, 4, 5, 6] as const, d.drill.step),
      bpm: Math.round(num(dr.bpm, d.drill.bpm, 30, 200)),
      stringOrder: oneOf(dr.stringOrder, ["original", "random"] as const, d.drill.stringOrder),
      auto: typeof dr.auto === "boolean" ? dr.auto : d.drill.auto,
      autoCycles: Math.round(num(dr.autoCycles, d.drill.autoCycles, 1, 10)),
      autoSeconds: Math.round(num(dr.autoSeconds, d.drill.autoSeconds, 5, 120)),
      step1Metronome: dr.step1Metronome === true,
    },
    input: {
      deviceId: typeof inp.deviceId === "string" ? inp.deviceId : null,
      deviceLabel: typeof inp.deviceLabel === "string" ? inp.deviceLabel : null,
      channel: Number.isInteger(inp.channel) && inp.channel >= 1 && inp.channel <= 32 ? inp.channel : d.input.channel,
      gateDb: Math.round(num(inp.gateDb, d.input.gateDb, -80, -10)),
    },
  };
  const unlocked: Record<string, Unlocked> = {};
  for (const inst of INSTRUMENTS) {
    const u = raw.unlocked[inst.id];
    if (!isObj(u)) continue;
    const size = unlockOrder(inst).length;
    const start = initialUnlocked(inst).pos2name;
    const clean = (v: unknown) =>
      [...new Set([...start, ...(intArray(v) ? (v as number[]) : []).filter((i) => i >= 0 && i < size)])].sort((a, b) => a - b);
    unlocked[inst.id] = { pos2name: clean(u.pos2name), name2pos: clean(u.name2pos) };
  }
  // v2 stores [ts in s, ms, 1|0]; v1 stored {ts, ms, correct}
  const toAttempt = (a: unknown): Attempt | null => {
    if (Array.isArray(a) && (a.length === 3 || a.length === 4) && Number.isFinite(a[0]) && Number.isFinite(a[1]) && (a[2] === 0 || a[2] === 1))
      return withFlags({ ts: a[0] * 1000, ms: a[1], correct: a[2] === 1 }, a[3] & 1 ? "guitar" : undefined, a[3] & 2 ? true : undefined);
    if (isObj(a) && Number.isFinite(a.ts) && Number.isFinite(a.ms) && typeof a.correct === "boolean")
      return withFlags({ ts: a.ts, ms: a.ms, correct: a.correct }, a.input === "guitar" ? "guitar" : undefined, a.corrected === true ? true : undefined);
    return null;
  };
  const cards: Record<string, CardStats> = {};
  for (const [id, c] of Object.entries(raw.cards))
    if (isObj(c) && Array.isArray(c.attempts)) {
      const attempts = c.attempts.map(toAttempt).filter((a): a is Attempt => a !== null);
      cards[id] = {
        attempts,
        total: Number.isFinite(c.total) ? c.total : attempts.length,
        wrong: Number.isFinite(c.wrong) ? c.wrong : attempts.filter((a: { correct: boolean }) => !a.correct).length,
        firstSeen: Number.isFinite(c.firstSeen) ? c.firstSeen : (attempts[0]?.ts ?? 0),
      };
    }
  const state: AppState = { version: 2, settings, unlocked, cards };
  for (const inst of INSTRUMENTS) getUnlocked(state, inst);
  return state;
}

/** Adds the guitar flags only when set, so keyboard attempts keep their old shape. */
export function withFlags(a: Attempt, input: "guitar" | undefined, corrected: true | undefined): Attempt {
  return { ...a, ...(input ? { input } : {}), ...(corrected ? { corrected } : {}) };
}
const flagsOf = (a: Attempt) => (a.input === "guitar" ? 1 : 0) | (a.corrected ? 2 : 0);

/** Compact form: attempts as [ts in s, ms, 1|0] or [ts, ms, 1|0, flags] with flags 1 = guitar, 2 = corrected. */
export function serialize(state: AppState): string {
  return JSON.stringify(state, (key, v) =>
    key === "attempts" && Array.isArray(v)
      ? v.map((a: Attempt) => (flagsOf(a) ? [Math.round(a.ts / 1000), Math.round(a.ms), a.correct ? 1 : 0, flagsOf(a)] : [Math.round(a.ts / 1000), Math.round(a.ms), a.correct ? 1 : 0]))
      : v,
  );
}

export function getUnlocked(state: AppState, inst: Instrument): Unlocked {
  return (state.unlocked[inst.id] ??= initialUnlocked(inst));
}
