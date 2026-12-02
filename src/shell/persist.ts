import { ShellDb } from "./db";
import type { Shared, Tool, Whole } from "./types";
import { defaultWhole, loadWhole, STORAGE_KEY } from "./whole";

export type Persistence =
  | { kind: "indexeddb"; db: ShellDb; whole: Whole }
  | { kind: "localStorage"; db: null; whole: Whole; error?: string };

/** IndexedDB when available (taking over an inlay-sessions localStorage save once), otherwise localStorage. */
export async function openPersistence(env: { idb?: IDBFactory; ls: Storage; now: number; tools: Tool[]; onBlocked?: () => void }): Promise<Persistence> {
  const fallback = (error?: string): Persistence => ({ kind: "localStorage", db: null, whole: loadWhole(env.ls, env.tools, env.now), ...(error && { error }) });
  if (!env.idb) return fallback();
  try {
    const db = await ShellDb.open(env.idb, env.tools, undefined, env.onBlocked);
    const stored = await db.load();
    if (stored) return { kind: "indexeddb", db, whole: stored };
    if (env.ls.getItem(STORAGE_KEY) === null) {
      // write the defaults once, so the db knows what is stored: a tab that never saved must not overwrite
      // another tab's first save with its defaults when it flushes before taking that save over
      const whole = defaultWhole(env.tools);
      await db.save(whole);
      return { kind: "indexeddb", db, whole };
    }
    // an earlier visit had to use localStorage: move it in, and drop the old key only after it is written
    const whole = loadWhole(env.ls, env.tools, env.now);
    await db.replaceAll(whole);
    env.ls.removeItem(STORAGE_KEY);
    return { kind: "indexeddb", db, whole };
  } catch (e) {
    return fallback(String((e as Error)?.message ?? e));
  }
}

/**
 * Ask the browser once to keep the data even when space runs low. Returns true if it asked now.
 * A refusal is remembered (persistAsked) so the question does not come back on every start.
 */
export async function requestPersistence(storage: StorageManager | undefined, shared: Shared): Promise<boolean> {
  if (!storage?.persist || !storage.persisted || shared.settings.persistAsked) return false;
  if (await storage.persisted()) return false;
  shared.settings.persistAsked = true;
  await storage.persist();
  return true;
}
