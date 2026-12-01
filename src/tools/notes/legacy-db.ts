// Reads NoteLearner's IndexedDB as its IdbStore left it, without changing it: no upgrade, no write, and no empty
// database created when it does not exist. The row-to-state assembly follows NoteLearner's IdbStore.load().
import type { Attempt } from "./core/stats";
import { withFlags } from "./core/store";

export const NOTELEARNER_DB = "notelearner";
const STORES = ["attempts", "practice", "state"];

type AttemptRow = { cardId: string; ts: number; ms: number; correct: boolean; input?: "guitar"; corrected?: true };
type StateRow = { key: string; value: unknown };

const req = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Opens without a version, so an existing database is never upgraded; a missing one is not created. */
function openIfExists(factory: IDBFactory, name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const open = factory.open(name);
    let missing = false;
    open.onupgradeneeded = (e) => {
      if (e.oldVersion !== 0) return;
      missing = true;
      open.transaction!.abort(); // aborting the first upgrade leaves no database behind
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = (e) => {
      e.preventDefault();
      if (missing) resolve(null);
      else reject(open.error);
    };
  });
}

/** NoteLearner's state in its own JSON shape (as its normalizeState reads it), or null when there is none. */
export async function readNoteLearnerDb(factory: IDBFactory, name = NOTELEARNER_DB): Promise<Record<string, unknown> | null> {
  const db = await openIfExists(factory, name);
  if (!db) return null;
  try {
    if (!STORES.every((s) => db.objectStoreNames.contains(s))) return null;
    const tx = db.transaction(STORES, "readonly");
    const [attempts, phases, rows] = await Promise.all(STORES.map((s) => req(tx.objectStore(s).getAll()))) as [AttemptRow[], { start: number; end: number; tool: string }[], StateRow[]];
    const kv = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Record<string, any>;
    if (!kv.settings) return null;
    const meta = (kv.cardMeta ?? {}) as Record<string, { total: number; wrong: number; firstSeen: number }>;
    const cards: Record<string, { attempts: Attempt[]; total: number; wrong: number; firstSeen: number }> = {};
    for (const a of attempts) {
      const c = (cards[a.cardId] ??= { attempts: [], total: 0, wrong: 0, firstSeen: a.ts });
      c.attempts.push(withFlags({ ts: a.ts, ms: a.ms, correct: a.correct }, a.input, a.corrected));
    }
    for (const [id, c] of Object.entries(cards)) {
      const m = meta[id];
      c.total = m?.total ?? c.attempts.length;
      c.wrong = m?.wrong ?? c.attempts.filter((a) => !a.correct).length;
      c.firstSeen = m?.firstSeen ?? c.firstSeen;
    }
    const clocks = kv.clocks ?? {};
    return {
      version: 2,
      settings: kv.settings,
      unlocked: kv.unlocked ?? {},
      cards,
      practice: { log: phases.map(({ start, end, tool }) => ({ start, end, tool })), stopwatch: clocks.stopwatch, timer: clocks.timer, lastSeen: clocks.lastSeen },
      lastExport: kv.lastExport ?? null,
    };
  } finally {
    db.close();
  }
}
