// On which pile a card lies in the card modes; drawing and moving them is ui/card-table.ts.
import { type RunCard, runState } from "./check";
import { targetFor } from "./cards";
import { dueAt, memoryOf } from "./memory";
import type { AppState } from "./store";

export type PileId = "open" | "again" | "today" | "week" | "later" | "stock" | "loose" | "solid";

/** Left: still to do. Right: done. */
export const PILES: Record<"check" | "learn" | "weak" | "free", { left: PileId[]; right: PileId[] }> = {
  check: { left: ["open", "again"], right: ["today", "week", "later"] },
  learn: { left: ["stock", "loose"], right: ["solid"] },
  weak: { left: ["loose"], right: ["solid"] },
  free: { left: ["loose"], right: ["solid"] },
};

const HOUR_MS = 3_600_000;

/** By when a card returns, rounded like the text on it (whenText): hours, up to 6 days, longer. */
export function returnPile(ms: number): "today" | "week" | "later" {
  const hours = Math.round(ms / HOUR_MS);
  return hours < 24 ? "today" : Math.round(hours / 24) < 7 ? "week" : "later";
}

export function checkPile(r: RunCard, st: AppState, now: number): PileId {
  const { state } = runState(r, st);
  if (state !== "known") return state === "open" ? "open" : "again";
  return returnPile(dueAt(memoryOf(st.cards[r.card.id], targetFor(r.card, st.settings.targetMs))!) - now);
}

export const learnPile = (seated: boolean): PileId => (seated ? "solid" : "loose");
