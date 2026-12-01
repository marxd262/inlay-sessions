// Inlay Notes' part of the stored state: settings, unlocks and per-card totals as values, every attempt as a row.
// The attempt bookkeeping (append new ones, rewrite a corrected last one) comes from NoteLearner's IdbStore.
import type { IdbAdapter, ToolData } from "../../shell/types";
import type { Attempt } from "./core/stats";
import { type AppState, defaultState, normalizeState, serialize, withFlags } from "./core/store";

type AttemptRow = { id?: number; cardId: string; ts: number; ms: number; correct: boolean; input?: "guitar"; corrected?: true };
const rowOf = (cardId: string, a: Attempt): AttemptRow => ({ cardId, ...withFlags({ ts: a.ts, ms: a.ms, correct: a.correct }, a.input, a.corrected) });
/** What makes an attempt different after a correction. */
const sig = (a: Attempt | undefined) => (a ? `${a.ts}|${a.ms}|${a.correct}|${a.input ?? ""}|${a.corrected ?? ""}` : "");

function attemptsAdapter(): IdbAdapter<AppState> {
  let savedAttempts = new Map<string, number>(); // cardId → attempts already stored
  let savedLast = new Map<string, string>(); // cardId → signature of its last attempt as stored
  const lastKey = new Map<string, number>(); // cardId → row id of its last attempt, to update it after a correction
  let staged: { counts: Map<string, number>; last: Map<string, string> } | null = null; // written, not yet committed
  const track = (st: AppState) => {
    savedAttempts = new Map(Object.entries(st.cards).map(([id, c]) => [id, c.attempts.length]));
    savedLast = new Map(Object.entries(st.cards).map(([id, c]) => [id, sig(c.attempts.at(-1))]));
  };
  return {
    stores: [{ name: "attempts", indexes: ["cardId", "ts"] }],
    kv: (st) => ({
      settings: st.settings,
      unlocked: st.unlocked,
      cardMeta: Object.fromEntries(Object.entries(st.cards).map(([id, c]) => [id, { total: c.total, wrong: c.wrong, firstSeen: c.firstSeen }])),
    }),
    load(kv, rows) {
      if (!kv.settings) return null;
      const meta = (kv.cardMeta ?? {}) as Record<string, { total: number; wrong: number; firstSeen: number }>;
      const cards: Record<string, { attempts: Attempt[]; total: number; wrong: number; firstSeen: number }> = {};
      lastKey.clear();
      for (const a of (rows.attempts ?? []) as AttemptRow[]) {
        const c = (cards[a.cardId] ??= { attempts: [], total: 0, wrong: 0, firstSeen: a.ts });
        c.attempts.push(withFlags({ ts: a.ts, ms: a.ms, correct: a.correct }, a.input, a.corrected));
        if (a.id !== undefined) lastKey.set(a.cardId, a.id); // rows come in key order: the last one wins
      }
      for (const [id, c] of Object.entries(cards)) {
        const m = meta[id];
        c.total = m?.total ?? c.attempts.length;
        c.wrong = m?.wrong ?? c.attempts.filter((a) => !a.correct).length;
        c.firstSeen = m?.firstSeen ?? c.firstSeen;
      }
      const st = normalizeState({ version: 2, settings: kv.settings, unlocked: kv.unlocked ?? {}, cards });
      if ("error" in st) return null;
      track(st);
      return st;
    },
    write(st, w) {
      let wrote = false;
      const counts = new Map(savedAttempts);
      for (const [cardId, c] of Object.entries(st.cards)) {
        const from = savedAttempts.get(cardId) ?? 0;
        const fresh = c.attempts.slice(from);
        fresh.forEach((a, i) => {
          w.add("attempts", rowOf(cardId, a), i === fresh.length - 1 ? (key) => lastKey.set(cardId, key) : undefined);
          wrote = true;
        });
        // a correction changes the last attempt in place: update its row instead of adding one
        const key = lastKey.get(cardId);
        if (!fresh.length && from > 0 && key !== undefined && sig(c.attempts.at(-1)) !== savedLast.get(cardId)) {
          w.put("attempts", { ...rowOf(cardId, c.attempts.at(-1)!), id: key });
          wrote = true;
        }
        counts.set(cardId, c.attempts.length);
      }
      // what this write covers, taken now: a correction made while it runs must still look unsaved afterwards
      staged = { counts, last: new Map(Object.entries(st.cards).map(([id, c]) => [id, sig(c.attempts.at(-1))])) };
      return wrote;
    },
    committed() {
      if (!staged) return;
      savedAttempts = staged.counts;
      savedLast = staged.last;
      staged = null;
    },
    forget() {
      savedAttempts.clear();
      savedLast.clear();
      lastKey.clear();
      staged = null;
    },
  };
}

export const notesData: ToolData<AppState> = {
  defaults: defaultState,
  normalize: normalizeState,
  serialize: (st) => JSON.parse(serialize(st)),
  growth(st, from) {
    const all = Object.values(st.cards).flatMap((c) => c.attempts);
    if (!all.length) return 0;
    const perAttempt = serialize({ ...st, unlocked: {} }).length / all.length; // shortcut: includes the small settings, fine for a forecast
    return all.filter((a) => a.ts >= from).length * perAttempt;
  },
  idb: attemptsAdapter(),
};
