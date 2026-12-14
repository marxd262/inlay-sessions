import type { Instrument } from "../../../shared/instrument";
import { buildCards, type Card, targetFor } from "./cards";
import { dueAt, gradeOf, memoryOf } from "./memory";
import { type AppState, askedKinds, getUnlocked } from "./store";
import { unlockedIdsFor } from "./unlock";

export type CheckCard = { card: Card; dueAt: number };

/** What the daily check can ask: unlocked cards of the chosen kinds that were answered before; soonest due first. */
export function checkCards(inst: Instrument, st: AppState): CheckCard[] {
  const unlocked = getUnlocked(st, inst);
  const ids = new Set(askedKinds(st.settings).flatMap((k) => [...unlockedIdsFor(inst, k, unlocked)]));
  return buildCards(inst)
    .flatMap((card) => {
      const m = ids.has(card.id) ? memoryOf(st.cards[card.id], targetFor(card, st.settings.targetMs)) : null;
      return m ? [{ card, dueAt: dueAt(m) }] : [];
    })
    .sort((a, b) => a.dueAt - b.dueAt);
}

export const dueCards = (list: CheckCard[], now: number): CheckCard[] => list.filter((c) => c.dueAt <= now);
/** The first card that becomes due later. */
export const nextDue = (list: CheckCard[], now: number): CheckCard | undefined => list.find((c) => c.dueAt > now);

/** A card of one run through the check; `from`: how many answers it had when the run began. */
export type RunCard = { card: Card; from: number };

/** A run is a fixed list, so it can be worked off: what becomes due meanwhile waits for the next one. */
export const startRun = (list: CheckCard[], st: AppState, now: number): RunCard[] =>
  dueCards(list, now).map(({ card }) => ({ card, from: st.cards[card.id].attempts.length }));

/** Read from the answers given in the run, so a corrected one counts as corrected. lapsed: forgotten at least once. */
export function runState({ card, from }: RunCard, st: AppState): { state: "open" | "missed" | "known"; lapsed: boolean } {
  const grades = (st.cards[card.id]?.attempts ?? []).slice(from).map((a) => gradeOf(a, targetFor(card, st.settings.targetMs)));
  return { state: !grades.length ? "open" : grades.at(-1) === 1 ? "missed" : "known", lapsed: grades.includes(1) };
}
