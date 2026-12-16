// Karten's evaluation per direction: the next card, how far it is, and the cards that hold it up (why, how often
// they come, what each still needs). Pure: numbers from core/outlook.ts in, HTML and fretboard marks out.
import type { Mark } from "../../../shared/fretboard";
import { type Instrument, stringNumber } from "../../../shared/instrument";
import { secs } from "../../../shared/fmt";
import { buildCards, type Card, cardIdFor, type Direction, type Position, targetFor } from "../core/cards";
import { drawShare, outlook } from "../core/outlook";
import { cardTimeMs, confidence, MIN_ATTEMPTS_SEATED, recentErrors } from "../core/stats";
import { type AppState, getUnlocked } from "../core/store";
import { unlockedCardIds, unlockedIdsFor } from "../core/unlock";
import { cardWeight } from "../core/select";
import { heat, heatMarks, UNSEEN } from "./heat";
import { label, t } from "./i18n";

export type StandIn = {
  inst: Instrument;
  dir: Direction;
  state: AppState;
  weights: { id: string; w: number }[]; // the selection weights of the whole pool
  hidden: string | null; // the card asked while paused: then no note is shown
};

export const MAX_ROWS = 6; // at the start every card holds up; a long list would be small print again

/** The selection weights of the unlocked cards of the chosen types, as Karten draws them. */
export function poolWeights(inst: Instrument, state: AppState, now = Date.now()): { id: string; w: number }[] {
  const u = getUnlocked(state, inst);
  const free = new Set(state.settings.cardTypes.flatMap((k) => [...unlockedIdsFor(inst, k, u)]));
  return [...byId(inst).values()].filter((c) => free.has(c.id)).map((c) => ({ id: c.id, w: cardWeight(state.cards[c.id], targetFor(c, state.settings.targetMs), now) }));
}

const cardsOf = new WeakMap<Instrument, Map<string, Card>>();
function byId(inst: Instrument): Map<string, Card> {
  let m = cardsOf.get(inst);
  if (!m) cardsOf.set(inst, (m = new Map(buildCards(inst).map((c) => [c.id, c]))));
  return m;
}

function look(x: StandIn) {
  const target = x.state.settings.targetMs[x.dir];
  const statsOf = (id: string) => x.state.cards[id];
  const unlocked = getUnlocked(x.state, x.inst)[x.dir];
  return { target, statsOf, unlocked, o: outlook(x.inst, x.dir, unlocked, statsOf, target, x.weights) };
}

/** While a card is asked every note is "?": a lone "?" would mark the answer's place of a question for a place. */
const noteOf = (x: StandIn, c: Card) => (x.hidden ? "?" : label(c.pc, "sharp"));
const placeText = (inst: Instrument, p: Position) => t().stand.place(stringNumber(inst, p.string), p.fret);
const cardPlace = (inst: Instrument, c: Card) =>
  c.dir === "pos2name" ? placeText(inst, c) : c.dir === "name2pos" ? t().string(stringNumber(inst, c.string)) : "";

export function standHtml(x: StandIn): string {
  const tr = t();
  const ts = tr.stand;
  const { target, statsOf, unlocked, o } = look(x);
  const cards = byId(x.inst);
  const missing = new Set(o.missing.map((m) => m.cardId));
  const sitting = o.unlocked - o.missing.length;

  const fields = [...unlockedCardIds(x.inst, x.dir, unlocked)] // a Set: name → position's frets 0 and 12 are one field
    .map((id) => {
      const s = statsOf(id);
      return `<i class="${missing.has(id) ? "open" : "sits"}" style="--c:${s?.attempts.length ? heat(confidence(s, target)) : UNSEEN}" data-card="${id}"></i>`;
    })
    .join("");
  const nextCard = o.next ? cards.get(cardIdFor(x.inst, x.dir, o.next)) : undefined;
  const when = !o.next ? ts.allUnlocked : !o.missing.length ? ts.withNext : o.answers === null ? ts.unknown : ts.inAbout(o.answers);
  const count = `<strong>${ts.sit(sitting, o.unlocked)}</strong>${o.missing.length ? ` · ${ts.missing(o.missing.length)}` : ""} · ${when}`;
  const rows = o.missing.slice(0, MAX_ROWS).map((m) => rowHtml(x, cards.get(m.cardId)!, m.needed, target));
  const more = o.missing.length > MAX_ROWS ? `<li class="stand-more">${tr.session.more(o.missing.length - MAX_ROWS)}</li>` : "";
  const tenth = Math.round(drawShare([...missing], x.weights) * 10);

  return `<section class="stand-dir" data-stand-dir="${x.dir}">
    <h2>${tr.dir[x.dir]} <span class="stand-of">${ts.of(o.unlocked, o.total, secs(target, 1))}</span></h2>
    ${o.next && nextCard ? `<p class="stand-next">${ts.next} <strong>${placeText(x.inst, o.next)} · ${noteOf(x, nextCard)}</strong></p>` : ""}
    <div class="stand-bar" role="img" aria-label="${ts.sit(sitting, o.unlocked)}">${fields}${o.next ? `<i class="next"></i>` : ""}</div>
    <p class="stand-count">${count}</p>
    ${o.missing.length ? `<h3>${ts.holdUp(o.missing.length, tenth)}</h3><ul class="stand-rows">${rows.join("")}${more}</ul>` : `<p class="stand-all">${ts.allSit(o.unlocked)}</p>`}
  </section>`;
}

function rowHtml(x: StandIn, c: Card, needed: number | null, target: number): string {
  const ts = t().stand;
  const s = x.state.cards[c.id];
  const n = s?.attempts.length ?? 0;
  const ema = cardTimeMs(s, target);
  const errors = recentErrors(s);
  const why = [!n ? ts.never : n < MIN_ATTEMPTS_SEATED ? ts.only(n, MIN_ATTEMPTS_SEATED) : "", ema !== null && ema > target ? ts.slow : "", errors ? ts.errors(errors) : ""]
    .filter(Boolean)
    .join(" · ");
  const reason = s?.attempts.some((a) => a.correct) ? ts.notForeseeableWhy : ts.noCorrectYet; // only wrong answers: no pace to read yet
  const need = needed !== null ? ts.need(needed) : `<span title="${reason}">${ts.notForeseeable}</span>`;
  const fill = ema === null ? 0 : Math.min(100, (ema / (2 * target)) * 100); // the target sits in the middle
  const colour = ema === null ? "transparent" : heat(confidence(s, target));
  return `<li data-card="${c.id}"><span class="stand-pos">${cardPlace(x.inst, c)}</span><span class="stand-note">${noteOf(x, c)}</span>
    <span class="stand-time"><span class="stand-track"><i style="width:${fill}%;background:${colour}"></i><b></b></span><span class="num">${ema === null ? "–" : secs(ema, 1)}</span></span>
    <span class="stand-why">${why}</span><span class="stand-need">${need}</span></li>`;
}

/** The direction's heatmap with the holding-up cards written on it and the next card ringed. */
export function standMarks(x: StandIn, hot: string | null): Mark[] {
  const { o } = look(x);
  const missing = new Set(o.missing.map((m) => m.cardId));
  const cards = byId(x.inst);
  return heatMarks(x.inst, x.dir, x.state).map((m) => {
    if (o.next && m.string === o.next.string && m.fret === o.next.fret) return { ...m, ring: true, locked: false, color: "transparent" };
    if (!missing.has(m.cardId!)) return m;
    return { ...m, tag: noteOf(x, cards.get(m.cardId!)!), hot: m.cardId === hot };
  });
}
