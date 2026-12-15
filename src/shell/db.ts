// IndexedDB persistence of the whole state: shared values and practice phases here, each tool's part through its
// IdbAdapter. Everything is written in one transaction; save() writes only what changed since the last save.
import { liftShared, normalizeShared } from "./whole";
import type { Interval, RowWriter, Tool, Whole } from "./types";

export const DB_NAME = "inlay-sessions";
/** The lowest version this build opens. Each build creates only its own tools' stores, and the standalone files share
 *  the database with the toolkit: a store a build misses is added by an upgrade to the next version, in any order. */
export const DB_VERSION = 3;

type StateRow = { key: string; value: unknown };

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const done = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("transaction aborted"));
  });
const phaseSig = (iv: Interval) => `${iv.start}|${iv.end}|${iv.tool}`;

export class ShellDb {
  private savedPhases = new Map<number, string>(); // row id → signature as last written
  private savedKv = ""; // JSON of the key/value rows as last written
  private queue: Promise<unknown> = Promise.resolve(); // writes run one after another, never interleaved

  /** Another tab upgraded the database (a newer build): this connection is closed, every access fails cleanly. */
  superseded = false;
  onSuperseded?: () => void;

  private constructor(private db: IDBDatabase, private tools: Tool[], private stores: string[]) {}

  private alive() {
    if (this.superseded) throw new Error("ShellDb: the database was updated in another tab; reload this page");
  }

  /** onBlocked: another tab (an older build without onversionchange) holds the database; the upgrade waits for it. */
  static async open(factory: IDBFactory, tools: Tool[], name = DB_NAME, onBlocked?: () => void): Promise<ShellDb> {
    const toolStores = tools.flatMap((t) => t.data.idb.stores.map((s) => ({ ...s, name: `${t.id}.${s.name}` })));
    const stores = ["state", "practice", ...toolStores.map((s) => s.name)];
    const openAt = (version?: number) => {
      const open = factory.open(name, version);
      open.onupgradeneeded = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains("state")) db.createObjectStore("state", { keyPath: "key" });
        if (!db.objectStoreNames.contains("practice")) {
          const practice = db.createObjectStore("practice", { keyPath: "id", autoIncrement: true });
          practice.createIndex("start", "start");
          practice.createIndex("tool", "tool");
        }
        for (const s of toolStores) {
          if (db.objectStoreNames.contains(s.name)) continue;
          const store = db.createObjectStore(s.name, { keyPath: "id", autoIncrement: true });
          for (const i of s.indexes) store.createIndex(i, i);
        }
      };
      open.onblocked = () => onBlocked?.();
      return req(open);
    };
    let db: IDBDatabase;
    try {
      db = await openAt(DB_VERSION);
    } catch (e) {
      if ((e as DOMException)?.name !== "VersionError") throw e;
      db = await openAt(); // another build already upgraded it further
    }
    // another build may upgrade at the same moment (and win the race): check again until every store is there
    for (let tries = 0; tries < 3 && stores.some((s) => !db.objectStoreNames.contains(s)); tries++) {
      const next = db.version + 1;
      db.close();
      db = await openAt(next);
    }
    // another tab's upgrade must not wait for this one: it closes, its next save fails visibly (banner)
    const inst = new ShellDb(db, tools, stores);
    db.onversionchange = () => {
      inst.superseded = true;
      db.close();
      inst.onSuperseded?.();
    };
    for (const t of tools) t.data.idb.forget(); // a new connection knows nothing as stored until it loads
    return inst;
  }

  close() {
    this.db.close();
  }

  /** The stored state, or null when the database is still empty. */
  async load(): Promise<Whole | null> {
    this.alive();
    const tx = this.db.transaction(this.stores, "readonly");
    const all = await Promise.all(this.stores.map((s) => req(tx.objectStore(s).getAll())));
    const byStore = Object.fromEntries(this.stores.map((s, i) => [s, all[i]]));
    const kv = Object.fromEntries((byStore.state as StateRow[]).map((r) => [r.key, r.value])) as Record<string, any>;
    if (!kv["shell.settings"]) return null;

    const own = (t: Tool) =>
      Object.fromEntries(Object.entries(kv).filter(([k]) => k.startsWith(`${t.id}.`)).map(([k, v]) => [k.slice(t.id.length + 1), v]));
    const clocks = kv["shell.clocks"] ?? {};
    const shared = normalizeShared({
      settings: liftShared(kv["shell.settings"], this.tools, Object.fromEntries(this.tools.map((t) => [t.id, own(t)]))),
      practice: { log: byStore.practice, ...clocks },
      lastExport: kv["shell.lastExport"],
      migrated: kv["shell.migrated"],
    });
    const tools: Record<string, unknown> = {};
    for (const t of this.tools) {
      const rows = Object.fromEntries(t.data.idb.stores.map((s) => [s.name, byStore[`${t.id}.${s.name}`]]));
      tools[t.id] = t.data.idb.load(own(t), rows) ?? t.data.defaults();
    }
    this.savedPhases = new Map(shared.practice.log.filter((i) => i.id !== undefined).map((i) => [i.id!, phaseSig(i)]));
    this.savedKv = JSON.stringify(this.kvRows({ version: 1, shared, tools }));
    return { version: 1, shared, tools };
  }

  /** Write what changed since the last save in one transaction. Returns true if anything was written. */
  save(w: Whole): Promise<boolean> {
    const run = this.queue.then(() => this.write(w, false));
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** replace: empty every store first, in the same transaction, so a failure leaves the old data and two tabs never interleave. */
  private async write(w: Whole, replace: boolean): Promise<boolean> {
    this.alive();
    const tx = this.db.transaction(this.stores, "readwrite");
    const practice = tx.objectStore("practice");
    let wrote = false;
    if (replace) {
      // the values of the shell and of this build's tools are all written again below (put overwrites); the state
      // store is not cleared, so a tool this file does not contain (bends.html importing) keeps its progress
      for (const s of this.stores) if (s !== "state") tx.objectStore(s).clear();
      for (const t of this.tools) t.data.idb.forget();
    }
    // after a clear nothing counts as stored: phases keep their ids and are put back under them
    const saved = replace ? new Map<number, string>() : this.savedPhases;
    const phases = new Map(saved);
    const rows = this.kvRows(w);
    const rowsJson = JSON.stringify(rows);
    try {
      const present = new Set(w.shared.practice.log.map((i) => i.id));
      for (const id of saved.keys())
        if (!present.has(id)) {
          practice.delete(id); // removed by the user
          phases.delete(id);
          wrote = true;
        }
      for (const iv of w.shared.practice.log) {
        const sig = phaseSig(iv);
        if (iv.id === undefined) {
          const r = practice.add({ start: iv.start, end: iv.end, tool: iv.tool });
          r.onsuccess = () => {
            iv.id = r.result as number;
            phases.set(iv.id, sig);
          };
          wrote = true;
        } else if (phases.get(iv.id) !== sig) {
          practice.put({ id: iv.id, start: iv.start, end: iv.end, tool: iv.tool });
          phases.set(iv.id, sig);
          wrote = true;
        }
      }

      for (const t of this.tools) {
        if (!(t.id in w.tools)) continue;
        const writer: RowWriter = {
          add: (store, row, onKey) => {
            const r = tx.objectStore(`${t.id}.${store}`).add(row);
            if (onKey) r.onsuccess = () => onKey(r.result as number);
          },
          put: (store, row) => void tx.objectStore(`${t.id}.${store}`).put(row),
          delete: (store, key) => void tx.objectStore(`${t.id}.${store}`).delete(key),
        };
        if (t.data.idb.write(w.tools[t.id], writer)) wrote = true;
      }

      if (rowsJson !== (replace ? "" : this.savedKv)) {
        const store = tx.objectStore("state");
        for (const r of rows) store.put(r);
        wrote = true;
      }
    } catch (e) {
      tx.abort(); // nothing of a half-built write reaches the database
      throw e;
    }

    await done(tx);
    for (const t of this.tools) if (t.id in w.tools) t.data.idb.committed?.();
    this.savedPhases = phases;
    this.savedKv = rowsJson;
    return wrote;
  }

  /** Replace everything, e.g. after an import. */
  replaceAll(w: Whole): Promise<void> {
    const run = this.queue.then(async () => {
      try {
        await this.write(w, true);
      } catch (e) {
        await this.load().catch(() => undefined); // the old data is still there: track it again
        throw e;
      }
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  async stats(): Promise<{ stores: Record<string, number>; version: number }> {
    this.alive();
    const tx = this.db.transaction(this.stores, "readonly");
    const counts = await Promise.all(this.stores.map((s) => req(tx.objectStore(s).count())));
    return { stores: Object.fromEntries(this.stores.map((s, i) => [s, counts[i]])), version: this.db.version };
  }

  private kvRows(w: Whole): StateRow[] {
    const p = w.shared.practice;
    const rows: StateRow[] = [
      { key: "shell.settings", value: w.shared.settings },
      { key: "shell.clocks", value: { stopwatch: p.stopwatch, timer: p.timer, lastSeen: p.lastSeen } },
      { key: "shell.lastExport", value: w.shared.lastExport },
      { key: "shell.migrated", value: w.shared.migrated },
    ];
    for (const t of this.tools)
      if (t.id in w.tools) for (const [k, v] of Object.entries(t.data.idb.kv(w.tools[t.id]))) rows.push({ key: `${t.id}.${k}`, value: v });
    return rows;
  }
}
