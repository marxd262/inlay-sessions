// The contract between the shell and its tools. A tool is a plain object the shell registers (see Tool below).
import type { Naming } from "../shared/note-names";
import type { Practice } from "./practice";

export type { Naming } from "../shared/note-names";
export type { Clock, Interval, Practice } from "./practice";

export type Lang = "de" | "en";
export type Theme = "system" | "light" | "dark";

/** Settings every tool shares. */
export type SharedSettings = {
  lang: Lang;
  theme: Theme;
  naming: Naming;
  tracker: { auto: boolean; collapsed: boolean };
  persistAsked: boolean;
  /** The guitar input every tool uses; channel is 1-based. */
  input: { deviceId: string | null; deviceLabel: string | null; channel: number; gateDb: number; detector: "yin" | "pitchy" };
  /** The measuring tools' calibration of that input (guitar page). */
  calibration: Calibration;
};
/** floorRms: linear RMS of the muted strings; latencySec: click to heard pluck; bleed: click echo window (mic only). */
export type Calibration = {
  inputType: "di" | "mic";
  floorRms: number | null;
  latencySec: number | null;
  bleed: { startSec: number; endSec: number } | null;
  bleedMeasured: boolean;
  a4: number;
};
/** migrated: legacy import id → when it ran; an entry means "never import again". */
export type Shared = { settings: SharedSettings; practice: Practice; lastExport: number | null; migrated: Record<string, number> };
/** Everything stored: the shared part and each tool's own state by tool id (unknown ids are kept, never dropped). */
export type Whole = { version: 1; shared: Shared; tools: Record<string, unknown> };

/** Writes into a tool's row stores inside the shell's save transaction; store names are the tool's own. */
export type RowWriter = {
  add(store: string, row: object, onKey?: (key: number) => void): void;
  put(store: string, row: object & { id: number }): void;
  delete(store: string, key: number): void;
};
export type IdbAdapter<S> = {
  /** Created as "<toolId>.<name>", keyPath "id", autoIncrement. */
  stores: { name: string; indexes: string[] }[];
  /** Small values, stored under "<toolId>.<key>". */
  kv(state: S): Record<string, unknown>;
  /** null: the tool has no data yet. */
  load(kv: Record<string, unknown>, rows: Record<string, any[]>): S | null;
  /** Writes only what changed since the last committed write; true if anything was written. */
  write(state: S, w: RowWriter): boolean;
  /** The transaction of the last write() completed: what it wrote now counts as stored. */
  committed?(): void;
  /** After a replaceAll: nothing counts as written any more. */
  forget(): void;
};
export type ToolData<S> = {
  defaults(): S;
  /** Untrusted input (stored, imported, fallback) → state, field by field. */
  normalize(raw: unknown): S | { error: string };
  /** JSON-able, compact: export and the localStorage fallback. */
  serialize(state: S): unknown;
  /** Characters added since `from`, for the storage forecast. */
  growth?(state: S, from: number): number;
  idb: IdbAdapter<S>;
};

export type LegacyEnv = { idb?: IDBFactory; ls: Storage; now: number };
export type LegacyResult<S> = { state: S; shared: Partial<Pick<Shared, "settings" | "practice" | "lastExport">> };
export type Legacy<S> = {
  /** Marker key in shared.migrated. */
  id: string;
  /** null: nothing there. Must only read the old app's storage, never write it. */
  read(env: LegacyEnv): Promise<LegacyResult<S> | { error: string } | null>;
  /** An exported file of the old app; null when the JSON is not in its format. */
  fromExport(json: unknown): LegacyResult<S> | null;
};

/** What a tool's page gets from the shell. */
export type ToolCtx<S> = {
  shared: Shared;
  state: S;
  /** Persist (debounced); false and a banner when storage refuses. */
  save(): boolean;
  notice(msg: string): void;
  /** Activity for automatic practice-time tracking. */
  ping(): void;
  /** The user stopped practising on purpose. */
  pauseTracking(): void;
  /**
   * What the page does while the tuner needs the guitar and quiet: every page that listens or clicks registers here,
   * or tuning counts as practice. true: stop; false: the tuner is closed. Forgotten when the page is left.
   */
  onHold(cb: (held: boolean) => void): void;
  /** Cover the bar's running times while the page measures timing: a ticking second is a beat. Ends with the page. */
  quiet?(on: boolean): void;
  /** Language or note names changed: rebuild shared chrome. */
  onLocale(): void;
  storage: "indexeddb" | "localStorage";
  /** Renders this tool's practice time (figures, 30 days by area, split by area, a link to the log) into el. */
  practiceView(el: HTMLElement): void;
};
/** Renders into root; returns a cleanup (timers, listeners, audio). arg: the rest of the hash after the route. */
export type Page<S = any> = (root: HTMLElement, app: ToolCtx<S>, arg?: string) => (() => void) | void;

/** What the shell's own pages (start, practice time, data) get. */
export type ShellCtx = {
  readonly whole: Whole;
  tools: Tool[];
  save(): boolean;
  /** Replace everything (import); false when writing failed. */
  replace(w: Whole): Promise<boolean>;
  notice(msg: string): void;
  /** Language, note names or design changed: apply them and rebuild shared chrome. */
  onLocale(): void;
  storage: "indexeddb" | "localStorage";
  /** Row counts per IndexedDB store; null without IndexedDB. */
  stats(): Promise<{ stores: Record<string, number>; version: number } | null>;
};
export type ShellPage = (root: HTMLElement, ctx: ShellCtx) => (() => void) | void;

export type Tool<S = any> = {
  /** Lowercase letters only; part of routes, storage keys and practice areas. */
  id: string;
  /** areas: names of the practice-time areas (see area()), shown on the practice-time page. */
  text(): { name: string; blurb: string; areas?: Record<string, string> };
  /** SVG markup. */
  icon: string;
  /** "" is the tool's start; keys have no leading slash. */
  routes: Record<string, Page<S>>;
  /** Practice-time area of a route, e.g. "drill"; "other" when none. */
  area(route: string): string;
  data: ToolData<S>;
  /** One line for the start-page tile. */
  summary?(state: S, shared: Shared): string;
  /** Where the start-page tile and its key go on (a route, "" the start), e.g. the metronome's last mode. */
  resume?(state: S): string;
  setLocale?(lang: Lang, naming: Naming): void;
  /** After loading, a legacy import or an import (Notes: setGuitarScale). */
  onState?(state: S): void;
  legacy?: Legacy<S>[];
  /**
   * Settings this tool stored itself before they became shared (Notes: the guitar input). `raw` is the tool's stored
   * part: serialized (localStorage, import) or its IndexedDB values. Used only while the shared part lacks them.
   */
  liftShared?(raw: unknown): Partial<SharedSettings>;
};
