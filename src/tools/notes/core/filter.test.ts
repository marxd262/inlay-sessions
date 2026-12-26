import { describe, expect, it } from "vitest";
import { GUITAR_6_STD, NATURAL_PCS } from "../../../shared/instrument";
import { CARD_KINDS, type CardKind } from "./cards";
import { ALL_PCS, type CardFilter, fittingIds, toggled } from "./filter";

const inst = GUITAR_6_STD;
const all = { pcs: ALL_PCS, strings: [0, 1, 2, 3, 4, 5] };
const n = (kind: CardKind, f: CardFilter) => fittingIds(inst, kind, f).size;

describe("the filter of the free practice", () => {
  it("everything chosen: every card of a kind, locked or not", () => {
    expect(CARD_KINDS.map((k) => n(k, all))).toEqual([78, 78, 72, 60, 12]);
  });
  it("naturals on strings 6 and 5", () => {
    const f = { pcs: NATURAL_PCS, strings: [0, 1] };
    expect([n("pos2name", f), n("name2pos", f)]).toEqual([16, 14]);
  });
  it("one accidental on one string: only its places", () => {
    expect([...fittingIds(inst, "pos2name", { pcs: [6], strings: [0] })]).toEqual(["gtr6-std:pos2name:0:2"]);
  });
  it("area cards need every string they lie on", () => {
    const f = { pcs: ALL_PCS, strings: [0, 1, 2, 3, 4] };
    expect([n("zone", f), n("allnote", f)]).toEqual([40, 0]);
    expect(n("zone", { pcs: ALL_PCS, strings: [0] })).toBe(0);
  });
  it("toggled adds in order, removes, keeps the last one and leaves its input alone", () => {
    const list = [0, 4];
    expect(toggled(list, 2)).toEqual([0, 2, 4]);
    expect(toggled(list, 4)).toEqual([0]);
    expect(toggled([4], 4)).toEqual([4]);
    expect(list).toEqual([0, 4]);
  });
});
