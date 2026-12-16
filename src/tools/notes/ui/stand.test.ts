// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { GUITAR_6_STD as inst } from "../../../shared/instrument";
import { buildCards, cardIdFor, type Direction, unlockOrder } from "../core/cards";
import { cardWeight } from "../core/select";
import { type Attempt, recordAttempt } from "../core/stats";
import { type AppState, defaultState, getUnlocked } from "../core/store";
import { unlockedCardIds } from "../core/unlock";
import { MAX_ROWS, poolWeights, type StandIn, standHtml, standMarks } from "./stand";

const T = 3000;
const ok = (ms: number): Attempt => ({ ts: 1, ms, correct: true });
const bad = (ms: number): Attempt => ({ ts: 1, ms, correct: false });
const SEATED = [ok(1000), ok(1000), ok(1000)];

/** The start cards of `dir`; `answers(i)` gives the attempts of the i-th, undefined: never asked. */
function stand(dir: Direction, answers: (i: number) => Attempt[] | undefined, hidden: string | null = null): { x: StandIn; ids: string[]; st: AppState } {
  const st = defaultState();
  const ids = [...unlockedCardIds(inst, dir, getUnlocked(st, inst)[dir])];
  ids.forEach((id, i) => {
    const list = answers(i);
    if (list) st.cards[id] = list.reduce<AppState["cards"][string] | undefined>((s, a) => recordAttempt(s, a), undefined)!;
  });
  const cards = buildCards(inst).filter((c) => ids.includes(c.id));
  const weights = cards.map((c) => ({ id: c.id, w: cardWeight(st.cards[c.id], T, 1) }));
  return { x: { inst, dir, state: st, weights, hidden }, ids, st };
}
const dom = (html: string) => Object.assign(document.createElement("div"), { innerHTML: html });
const rowOf = (html: string, id: string) => dom(html).querySelector<HTMLElement>(`.stand-rows li[data-card="${id}"]`)!;

describe("standHtml", () => {
  it("names the next card and counts who sits", () => {
    const { x } = stand("pos2name", (i) => (i < 9 ? SEATED : [ok(5000)]));
    const html = standHtml(x);
    expect(html).toContain("Nächste Karte:");
    expect(html).toContain("9 von 12 sitzen");
    expect(html).toContain("3 fehlen noch");
    expect(html).toMatch(/Diese 3 bremsen – sie kommen (in etwa \d+ von 10 Ziehungen|zurzeit selten dran)/);
  });
  it("one blocker: singular", () => {
    const { x } = stand("pos2name", (i) => (i < 11 ? SEATED : [ok(5000)]));
    const html = standHtml(x);
    expect(html).toContain("1 fehlt noch");
    expect(html).toContain("Diese Karte bremst – sie kommt");
  });
  it("says why a card holds up", () => {
    const { x, ids } = stand("pos2name", (i) => (i === 0 ? [ok(1.6 * T), bad(1.4 * T)] : i === 1 ? undefined : SEATED));
    const html = standHtml(x);
    const slow = rowOf(html, ids[0]).textContent!;
    expect(slow).toContain("erst 2 von 3 Antworten");
    expect(slow).toContain("zu langsam");
    expect(slow).toContain("1 Fehler zuletzt");
    const unseen = rowOf(html, ids[1]).textContent!;
    expect(unseen).toContain("noch nie gefragt");
    expect(unseen).toContain("noch ca. 3 Antworten");
  });
  it("not foreseeable: says why, and differently when no answer was right yet", () => {
    const { x, ids } = stand("pos2name", (i) => (i === 0 ? [bad(1000), bad(1000)] : i === 1 ? [ok(5000)] : SEATED));
    const html = standHtml(x);
    const why = (id: string) => rowOf(html, id).querySelector(".stand-need [title]")!.getAttribute("title");
    expect(why(ids[0])).toBe("Noch keine richtige Antwort.");
    expect(why(ids[1])).toContain("langsamer als das Ziel");
  });
  it("shows at most six rows", () => {
    const { x } = stand("pos2name", () => undefined);
    const html = standHtml(x);
    expect(dom(html).querySelectorAll(".stand-rows li[data-card]")).toHaveLength(MAX_ROWS);
    expect(html).toContain("… und 6 weitere");
  });
  it("all seated", () => {
    const { x } = stand("pos2name", () => SEATED);
    const html = standHtml(x);
    expect(html).toContain("Alle 12 Karten sitzen.");
    expect(dom(html).querySelector(".stand-rows")).toBeNull();
  });
  it("everything unlocked: no next card", () => {
    const { x } = stand("pos2name", () => SEATED);
    getUnlocked(x.state, inst).pos2name = unlockOrder(inst).map((_, i) => i);
    const html = standHtml(x);
    expect(html).not.toContain("Nächste Karte:");
    expect(html).toContain("Alles freigeschaltet");
    expect(dom(html).querySelector(".stand-bar .next")).toBeNull();
  });
  it("name → position: one field per card", () => {
    const { x, ids } = stand("name2pos", () => SEATED);
    expect(dom(standHtml(x)).querySelectorAll(".stand-bar i[data-card]")).toHaveLength(ids.length);
  });
  it("hides the asked card's note", () => {
    const { x, ids } = stand("pos2name", (i) => (i === 0 ? [ok(5000)] : SEATED), null);
    const hidden = { ...x, hidden: ids[0] };
    expect(rowOf(standHtml(hidden), ids[0]).querySelector(".stand-note")!.textContent).toBe("?");
    expect(standMarks(hidden, null).find((m) => m.cardId === ids[0])!.tag).toBe("?");
  });
  it("while a card is asked, every note is hidden: a lone \"?\" would mark the answer's place", () => {
    const { x, ids } = stand("pos2name", (i) => (i < 9 ? SEATED : [ok(5000)]));
    const html = standHtml({ ...x, hidden: ids[0] });
    for (const n of dom(html).querySelectorAll(".stand-note")) expect(n.textContent).toBe("?");
    expect(dom(html).querySelector(".stand-next strong")!.textContent).toMatch(/ · \?$/);
    expect(standMarks({ ...x, hidden: ids[0] }, null).filter((m) => m.tag).every((m) => m.tag === "?")).toBe(true);
  });
  it("hides the note of the other direction's card on the same place", () => {
    // asked: name → position "the note of the open low E string"; the position → name card of that place would say it
    const { x, ids } = stand("pos2name", (i) => (i === 0 ? [ok(5000)] : SEATED));
    const asked = buildCards(inst).find((c) => c.dir === "name2pos" && c.string === unlockOrder(inst)[0].string && c.frets.includes(unlockOrder(inst)[0].fret))!;
    expect(ids[0]).toBe(cardIdFor(inst, "pos2name", unlockOrder(inst)[0]));
    const hidden = { ...x, hidden: asked.id };
    expect(rowOf(standHtml(hidden), ids[0]).querySelector(".stand-note")!.textContent).toBe("?");
    expect(standMarks(hidden, null).find((m) => m.cardId === ids[0])!.tag).toBe("?");
  });
});

describe("standMarks", () => {
  it("tags blockers and rings the next card", () => {
    const { x, ids } = stand("pos2name", (i) => (i < 9 ? SEATED : [ok(5000)]));
    const ms = standMarks(x, ids[9]);
    expect(ms.filter((m) => m.tag)).toHaveLength(3);
    expect(ms.find((m) => m.cardId === ids[9])!.hot).toBe(true);
    const ring = ms.filter((m) => m.ring);
    expect(ring).toHaveLength(1);
    expect(ring[0]).toMatchObject({ ...unlockOrder(inst)[12], locked: false });
  });
  it("name → position: both places of a blocker carry its tag", () => {
    const { x, ids } = stand("name2pos", (i) => (i === 0 ? [ok(5000)] : SEATED));
    const tagged = standMarks(x, null).filter((m) => m.tag);
    expect(tagged.every((m) => m.cardId === ids[0])).toBe(true);
    expect(tagged.length).toBe(unlockOrder(inst).filter((p) => cardIdFor(inst, "name2pos", p) === ids[0]).length);
  });
});

describe("poolWeights", () => {
  it("weighs every unlocked card of the chosen types", () => {
    const st = defaultState();
    st.settings.cardTypes = ["pos2name", "name2pos"];
    const u = getUnlocked(st, inst);
    const ids = [...unlockedCardIds(inst, "pos2name", u.pos2name), ...unlockedCardIds(inst, "name2pos", u.name2pos)];
    const w = poolWeights(inst, st, 1);
    expect(w.map((x) => x.id).sort()).toEqual(ids.sort());
    expect(w.every((x) => x.w > 0)).toBe(true);
  });
});
