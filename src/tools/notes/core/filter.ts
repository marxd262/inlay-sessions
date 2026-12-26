// The free practice's choice: which notes on which strings are asked, locked or not.
import { type Instrument, isNatural } from "../../../shared/instrument";
import { buildCards, type Card, type CardKind, isArea } from "./cards";

/** Pitch classes and string indices (0 = low E); both sorted and never empty. */
export type CardFilter = { pcs: number[]; strings: number[] };

export const ALL_PCS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
export const ACCIDENTAL_PCS = ALL_PCS.filter((pc) => !isNatural(pc));

/** An area card asks for all its places at once, so it needs every string they lie on. */
export function fits(card: Card, f: CardFilter): boolean {
  const strings = isArea(card) ? card.positions.map((p) => p.string) : [card.string];
  return f.pcs.includes(card.pc) && strings.every((s) => f.strings.includes(s));
}

export function fittingIds(inst: Instrument, kind: CardKind, f: CardFilter): Set<string> {
  return new Set(buildCards(inst).filter((c) => c.dir === kind && fits(c, f)).map((c) => c.id));
}

/** Adds or removes `v`; the last one stays, so there is always something to ask. */
export function toggled(list: number[], v: number): number[] {
  if (!list.includes(v)) return [...list, v].sort((a, b) => a - b);
  return list.length > 1 ? list.filter((x) => x !== v) : list;
}
