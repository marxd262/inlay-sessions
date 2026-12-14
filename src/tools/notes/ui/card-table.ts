// The table of the card modes: piles left and right, one card in the middle, and their moves. It knows neither modes
// nor progress; session.ts says which card goes where. A card always stands at its final place in the layout and only
// its transform moves, so a resize during a move shifts nothing.
import type { PileId } from "../core/piles";

/** The front of a card. prompt: the place in words; note: what the answer came to; all our own strings. */
export type Face = { kind?: string; prompt?: string; big: string; sub?: string; note?: string; mark?: "ok" | "bad" };
/** cards: their ids; extra: cards without an id here (the locked ones). */
export type Pile = { id: PileId; name: string; cards: string[]; extra?: number };

/** Share of a move after which the card is turned far enough to read it (with EASE). */
export const READABLE = 0.35;
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const PUT = 1.15; // filing takes a little longer than drawing
const REACT_MS = 160;
const LAYERS = 5;

const REAR = `<div class="ct-face rear" aria-hidden="true"><i></i><i></i></div>`;
const span = (cls: string, text?: string, attr = "") => (text ? `<span class="${cls}"${attr}>${text}</span>` : "");
const frontHtml = (f: Face) =>
  `<div class="ct-face front${f.mark ? ` ${f.mark}` : ""}${f.note ? " answered" : ""}${f.prompt ? " words" : ""}">${span("ct-kind", f.kind)}${span("ct-prompt", f.prompt, " data-prompt")}${span("big", f.big)}${span("sub", f.sub)}${span("card-note", f.note)}</div>`;

export function createCardTable(host: HTMLElement, motionMs: () => number) {
  host.innerHTML = `<div class="card-table"><div class="ct-group" data-left></div><div class="ct-center"></div><div class="ct-group ct-right" data-right></div></div>`;
  const root = host.firstElementChild as HTMLElement;
  const center = root.querySelector<HTMLElement>(".ct-center")!;
  let sides: [Pile[], Pile[]] = [[], []];
  let onTable: { id: string; face: Face; covered: boolean } | null = null;
  let turning: Animation | undefined; // the card on the table being drawn or (un)covered
  const flying = new Map<HTMLElement, string | null>(); // copies on their way, with the card's id
  let disposed = false;

  const motion = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : motionMs());
  const cardEl = () => center.firstElementChild as HTMLElement | null;
  const pileEl = (id: PileId) => root.querySelector<HTMLElement>(`[data-pile="${id}"]`);

  function pileHtml(p: Pile): string {
    const away = new Set([onTable?.id, ...flying.values()]);
    const n = p.cards.filter((c) => !away.has(c)).length + (p.extra ?? 0);
    const layers = Array.from({ length: Math.min(n, LAYERS) }, (_, i) => `<div class="ct-layer" style="transform:translate(${i * 1.5}px,${-i * 2}px)">${REAR}</div>`);
    return `<div class="ct-pile${n ? "" : " empty"}" data-pile="${p.id}"><span class="ct-name">${p.name}</span><span class="ct-count">${n}</span><div class="ct-spot">${layers.join("") || `<div class="ct-slot"></div>`}</div></div>`;
  }
  function renderPiles() {
    root.querySelector("[data-left]")!.innerHTML = sides[0].map(pileHtml).join("");
    root.querySelector("[data-right]")!.innerHTML = sides[1].map(pileHtml).join("");
  }
  function renderCard() {
    center.innerHTML = onTable ? `<div class="ct-card${onTable.covered ? " covered" : ""}">${onTable.covered ? `<div class="ct-face front"></div>` : frontHtml(onTable.face)}${REAR}</div>` : "";
  }
  /** The move from the middle onto a pile, as a transform; middle to middle. */
  function toPile(id: PileId): string | null {
    const spot = pileEl(id)?.querySelector(".ct-spot")?.getBoundingClientRect();
    if (!spot) return null;
    const c = center.getBoundingClientRect();
    return `translate(${spot.left + spot.width / 2 - c.left - c.width / 2}px,${spot.top + spot.height / 2 - c.top - c.height / 2}px) scale(${spot.width / c.width})`;
  }
  function settle() {
    turning?.finish();
    turning = undefined;
  }
  function fly(html: string, id: string | null, frames: Keyframe[], ms: number, to: PileId) {
    const c = center.getBoundingClientRect(), r = root.getBoundingClientRect();
    const el = document.createElement("div");
    el.className = "ct-fly";
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = `left:${c.left - r.left}px;top:${c.top - r.top}px;width:${c.width}px;height:${c.height}px`;
    el.innerHTML = `<div class="ct-card">${html}</div>`;
    root.append(el);
    flying.set(el, id);
    (el.firstElementChild as HTMLElement).animate(frames, { duration: ms, easing: EASE, fill: "forwards" }).onfinish = () => {
      if (disposed) return;
      flying.delete(el);
      el.remove();
      renderPiles();
      pileEl(to)?.classList.add("bump");
    };
  }

  return {
    piles(left: Pile[], right: Pile[]): void {
      sides = [left, right];
      renderPiles();
    },
    /** Takes a card from its pile; returns the ms until it can be read. */
    draw(id: string, face: Face, from: PileId): number {
      settle();
      onTable = { id, face, covered: false };
      const start = toPile(from);
      renderCard();
      renderPiles();
      const ms = motion();
      if (!ms || !start) return 0;
      turning = cardEl()!.animate([{ transform: `${start} rotateY(180deg)` }, { transform: "none" }], { duration: ms, easing: EASE });
      return ms * READABLE;
    },
    /** Changes the card on the table in place. */
    face(face: Face): void {
      if (!onTable) return;
      onTable.face = face;
      if (!onTable.covered) cardEl()!.querySelector(".front")!.outerHTML = frontHtml(face);
    },
    /** A short pulse for right, a shake for wrong. */
    react(ok: boolean): void {
      if (!onTable || !motion()) return;
      const frames = ok ? ["scale(1)", "scale(1.04)", "scale(1)"] : [0, -5, 4, -2, 0].map((x) => `translateX(${x}px)`);
      cardEl()!.animate(frames.map((transform) => ({ transform })), { duration: REACT_MS, easing: "ease-out" });
    },
    /** Files the card on the table, face down; it flies as a copy, so the next one can come already. */
    put(to: PileId): void {
      settle();
      if (!onTable) return;
      const { id, face, covered } = onTable;
      const end = toPile(to);
      const ms = motion();
      onTable = null;
      renderCard();
      if (ms && end) fly(`${covered ? "" : frontHtml(face)}${REAR}`, id, [{ transform: "none" }, { transform: `${end} rotateY(-180deg)` }], ms * PUT, to);
      renderPiles();
    },
    /** Takes the card off the table without a move. */
    clear(): void {
      settle();
      onTable = null;
      renderCard();
      renderPiles();
    },
    /** One unlocked card, face down from pile to pile. */
    deal(from: PileId, to: PileId): void {
      const a = toPile(from), b = toPile(to), ms = motion();
      if (ms && a && b) fly(REAR, null, [{ transform: `${a} rotateY(180deg)` }, { transform: `${b} rotateY(180deg)` }], ms * 2, to);
    },
    /** Turns the card over in place; uncovering returns the ms until it can be read again. */
    cover(covered: boolean): number {
      settle();
      if (!onTable || onTable.covered === covered) return 0;
      onTable.covered = covered;
      renderCard(); // a covered question leaves the document, not only the eye
      const ms = motion();
      if (!ms) return 0;
      const turn = [{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }];
      turning = cardEl()!.animate(covered ? turn : turn.reverse(), { duration: ms, easing: EASE });
      return covered ? 0 : ms * READABLE;
    },
    /** Ends a running draw at once: someone answered already. */
    settle,
    dispose(): void {
      disposed = true;
      flying.clear();
      host.innerHTML = "";
    },
  };
}
