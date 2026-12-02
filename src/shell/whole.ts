// The whole stored state: what every tool shares plus each tool's own part. Untrusted input (a save, an import) is
// normalized field by field; data of tools that are not registered is kept as it is, never dropped.
import { type Clock, emptyPractice, type Practice } from "./practice";
import type { Shared, SharedSettings, Tool, Whole } from "./types";

export const STORAGE_KEY = "inlay-sessions.v1";
/** localStorage holds about 5 MB per origin (characters ≈ bytes for this data). */
export const STORAGE_LIMIT = 5_000_000;
/** "<toolId>.<area>" or "shell". */
export const TOOL_KEY = /^([a-z]+\.[a-z]+|shell)$/;

/** The first language in the user's preference list that the app speaks (by primary subtag), else English. */
export function preferredLang(languages: readonly string[]): "de" | "en" {
  for (const l of languages) {
    const primary = l.toLowerCase().split("-")[0];
    if (primary === "de" || primary === "en") return primary;
  }
  return "en";
}

/** The browser's preferred languages, most wanted first; empty outside a browser. */
export function browserLanguages(): readonly string[] {
  const nav = typeof navigator !== "undefined" ? navigator : undefined;
  return nav?.languages?.length ? nav.languages : nav?.language ? [nav.language] : [];
}

const defaultSettings = (): SharedSettings => ({
  lang: preferredLang(browserLanguages()),
  theme: "system",
  naming: "en",
  tracker: { auto: true, collapsed: false },
  persistAsked: false,
  input: { deviceId: null, deviceLabel: null, channel: 1, gateDb: GATE_DB, detector: "pitchy" },
  calibration: { inputType: "di", floorRms: null, latencySec: null, bleed: null, bleedMeasured: false, a4: 440 },
});

export const defaultShared = (): Shared => ({ settings: defaultSettings(), practice: emptyPractice(), lastExport: null, migrated: {} });

export function defaultWhole(tools: Tool[]): Whole {
  return { version: 1, shared: defaultShared(), tools: Object.fromEntries(tools.map((t) => [t.id, t.data.defaults()])) };
}

/** Default noise gate (dB) of the guitar input. */
const GATE_DB = -50;

const isObj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const oneOf = <T>(v: unknown, opts: readonly T[], def: T): T => (opts.includes(v as T) ? (v as T) : def);
/** A moment in ms that a Date can hold (0 … 8.64e15): absurd numbers from a broken file would turn into Infinity. */
const ms = (v: unknown): v is number => fin(v) && v >= 0 && v <= 8.64e15;
/** No practice phase is longer than a day: a longer one (a broken file) is cut back instead of being split day by day. */
const MAX_PHASE_MS = 86_400_000;
const phaseEnd = (start: number, end: number) => Math.min(end, start + MAX_PHASE_MS);
const clock = (v: unknown): Clock =>
  isObj(v) && ms(v.acc) ? { acc: v.acc, since: ms(v.since) ? v.since : null } : { acc: 0, since: null };

/** Log stored as [start s, end s, tool key] or, from IndexedDB, as objects in ms with their record id. */
export function normalizePractice(raw: unknown): Practice {
  const p = emptyPractice();
  if (!isObj(raw)) return p;
  if (Array.isArray(raw.log))
    for (const e of raw.log)
      if (Array.isArray(e) && fin(e[0]) && fin(e[1]) && ms(e[0] * 1000) && ms(e[1] * 1000) && e[1] >= e[0] && typeof e[2] === "string" && TOOL_KEY.test(e[2]))
        p.log.push({ start: e[0] * 1000, end: phaseEnd(e[0] * 1000, e[1] * 1000), tool: e[2] });
      else if (isObj(e) && ms(e.start) && ms(e.end) && e.end >= e.start && typeof e.tool === "string" && TOOL_KEY.test(e.tool))
        p.log.push(fin(e.id) ? { start: e.start, end: phaseEnd(e.start, e.end), tool: e.tool, id: e.id } : { start: e.start, end: phaseEnd(e.start, e.end), tool: e.tool });
  p.stopwatch = clock(raw.stopwatch);
  const t = isObj(raw.timer) ? raw.timer : {};
  p.timer = { ...clock(t), duration: ms(t.duration) ? t.duration : 0 };
  p.lastSeen = ms(raw.lastSeen) ? raw.lastSeen : 0;
  return p; // autoOpen is not restored: a reload starts a new auto phase
}

export function normalizeSettings(raw: unknown): SharedSettings {
  const s = isObj(raw) ? raw : {};
  const d = defaultSettings();
  const inp = isObj(s.input) ? s.input : {};
  const c = isObj(s.calibration) ? s.calibration : {};
  const b = isObj(c.bleed) ? c.bleed : {};
  const within = (v: unknown, lo: number, hi: number): v is number => fin(v) && v >= lo && v <= hi;
  return {
    lang: oneOf(s.lang, ["de", "en"] as const, d.lang),
    theme: oneOf(s.theme, ["system", "light", "dark"] as const, d.theme),
    naming: oneOf(s.naming, ["en", "de", "solfege"] as const, d.naming),
    tracker: {
      auto: typeof s.tracker?.auto === "boolean" ? s.tracker.auto : d.tracker.auto,
      collapsed: typeof s.tracker?.collapsed === "boolean" ? s.tracker.collapsed : d.tracker.collapsed,
    },
    persistAsked: s.persistAsked === true,
    input: {
      deviceId: typeof inp.deviceId === "string" ? inp.deviceId : null,
      deviceLabel: typeof inp.deviceLabel === "string" ? inp.deviceLabel : null,
      channel: Number.isInteger(inp.channel) && inp.channel >= 1 && inp.channel <= 32 ? inp.channel : d.input.channel,
      gateDb: fin(inp.gateDb) ? Math.round(Math.min(-10, Math.max(-80, inp.gateDb))) : d.input.gateDb,
      detector: inp.detector === "yin" ? "yin" : "pitchy",
    },
    calibration: {
      inputType: c.inputType === "mic" ? "mic" : "di",
      floorRms: within(c.floorRms, 0, 1) ? c.floorRms : null,
      latencySec: within(c.latencySec, -1, 1) ? c.latencySec : null,
      bleed: within(b.startSec, 0, 1) && within(b.endSec, 0, 1) && b.endSec >= b.startSec ? { startSec: b.startSec, endSec: b.endSec } : null,
      bleedMeasured: c.bleedMeasured === true,
      a4: within(c.a4, 430, 450) ? c.a4 : d.calibration.a4,
    },
  };
}

/** Raw shared settings plus what tools stored themselves before it became shared; keys already there win. */
export function liftShared(settings: unknown, tools: Tool[], parts: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = isObj(settings) ? { ...settings } : {};
  for (const t of tools)
    if (t.liftShared && t.id in parts)
      for (const [k, v] of Object.entries(t.liftShared(parts[t.id]))) if (!(k in out)) out[k] = v;
  return out;
}

export function normalizeShared(raw: unknown): Shared {
  const s = isObj(raw) ? raw : {};
  const migrated: Record<string, number> = {};
  if (isObj(s.migrated)) for (const [k, v] of Object.entries(s.migrated)) if (fin(v)) migrated[k] = v;
  return { settings: normalizeSettings(s.settings), practice: normalizePractice(s.practice), lastExport: fin(s.lastExport) ? s.lastExport : null, migrated };
}

/** Validate untrusted JSON; a tool part its tool cannot read makes the whole input an error (the caller keeps a backup). */
export function normalizeWhole(raw: unknown, tools: Tool[]): Whole | { error: string } {
  // both parts are required: a bare {version: 1} (or an old NoteLearner v1 export) must never pass as an empty backup
  if (!isObj(raw) || raw.version !== 1 || !isObj(raw.shared) || !isObj(raw.tools)) return { error: "badVersion" };
  const parts = isObj(raw.tools) ? { ...raw.tools } : {};
  for (const t of tools) {
    if (!(t.id in parts)) {
      parts[t.id] = t.data.defaults();
      continue;
    }
    const s = t.data.normalize(parts[t.id]);
    if (isObj(s) && "error" in s && Object.keys(s).length === 1) return { error: `${t.id}: ${s.error}` };
    parts[t.id] = s;
  }
  const shared = { ...raw.shared, settings: liftShared(raw.shared.settings, tools, isObj(raw.tools) ? raw.tools : {}) };
  return { version: 1, shared: normalizeShared(shared), tools: parts };
}

/** Compact JSON: practice log as [start s, end s, tool key], each tool in its own serialized form. */
export function serializeWhole(w: Whole, tools: Tool[]): string {
  const p = w.shared.practice;
  const shared = {
    ...w.shared,
    practice: { log: p.log.map((i) => [Math.round(i.start / 1000), Math.round(i.end / 1000), i.tool]), stopwatch: p.stopwatch, timer: p.timer, lastSeen: p.lastSeen },
  };
  const parts: Record<string, unknown> = { ...w.tools };
  for (const t of tools) if (t.id in parts) parts[t.id] = t.data.serialize(parts[t.id]);
  return JSON.stringify({ version: 1, shared, tools: parts });
}

export function loadWhole(storage: Storage, tools: Tool[], now: number): Whole {
  const text = storage.getItem(STORAGE_KEY);
  if (text === null) return defaultWhole(tools);
  let parsed: Whole | { error: string };
  try {
    parsed = normalizeWhole(JSON.parse(text), tools);
  } catch {
    parsed = { error: "JSON" };
  }
  if ("error" in parsed) {
    try {
      storage.setItem(`${STORAGE_KEY}.corrupt-${now}`, text); // never silently drop progress
    } catch {
      // storage full: start anyway, the corrupt text stays under the main key until the next save
    }
    return defaultWhole(tools);
  }
  return parsed;
}

export const exportJson = serializeWhole;

/** A backup of this app, or an export of an app a tool came from (through that tool's legacy import). */
export function parseImport(text: string, tools: Tool[]): Whole | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: "badJson" };
  }
  const own = normalizeWhole(json, tools);
  if (!("error" in own)) return own;
  for (const tool of tools)
    for (const legacy of tool.legacy ?? []) {
      const r = legacy.fromExport(json);
      if (!r) continue;
      const w = defaultWhole(tools);
      w.tools[tool.id] = r.state;
      w.shared = { ...w.shared, ...r.shared, settings: { ...w.shared.settings, ...r.shared.settings } };
      return w;
    }
  return own;
}
