// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeMotion } from "../core/testutil";
import { createCardTable, type Pile } from "./card-table";

let motion: ReturnType<typeof fakeMotion>;
let ms = 420;
let table: ReturnType<typeof createCardTable>;
let host: HTMLElement;
const ids = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `c${i + from}`);
const left = (cards: string[], extra?: number): Pile[] => [{ id: "stock", name: "Gesperrt", cards: [], extra }, { id: "loose", name: "Sitzt noch nicht", cards }];
const right = (cards: string[]): Pile[] => [{ id: "solid", name: "Sitzt", cards }];
const count = (id: string) => host.querySelector(`[data-pile="${id}"] .ct-count`)!.textContent;
const A = { kind: "Wo liegt er?", big: "A", sub: "Saite 5" };

beforeEach(() => {
  ms = 420;
  motion = fakeMotion();
  // the piles lie left of the middle, 72 px wide; the middle card is 112 px wide
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const [x, w, h] = this.matches(".ct-spot") ? [40, 72, 98] : this.matches(".ct-center") ? [500, 112, 152] : [10, 1000, 160];
    return { left: x, top: 20, width: w, height: h, right: x + w, bottom: 20 + h, x, y: 20, toJSON: () => ({}) };
  });
  host = document.createElement("div");
  document.body.replaceChildren(host);
  table = createCardTable(host, () => ms);
});
afterEach(() => {
  table.dispose();
  motion.restore();
  vi.restoreAllMocks();
});

describe("card table", () => {
  it("shows name and count above each pile", () => {
    table.piles(left(["a"], 130), right([]));
    const stock = host.querySelector('[data-pile="stock"]')!;
    expect([...stock.children].map((c) => c.className.split(" ")[0])).toEqual(["ct-name", "ct-count", "ct-spot"]);
    expect(stock.querySelector(".ct-name")!.textContent).toBe("Gesperrt");
    expect(count("stock")).toBe("130");
    expect(stock.querySelectorAll(".ct-layer")).toHaveLength(5);
    expect(host.querySelector('[data-pile="solid"] .ct-slot')).not.toBeNull();
    expect(host.querySelector('[data-pile="solid"] .ct-layer')).toBeNull();
  });
  it("draw starts from its pile and says when the card is readable", () => {
    table.piles(left(["a", "b"]), right([]));
    expect(table.draw("a", A, "loose")).toBeCloseTo(147);
    const [move] = motion.cards();
    expect(move.ms).toBe(420);
    expect(move.frames[0].transform).toBe(`translate(-480px,-27px) scale(${72 / 112}) rotateY(180deg)`); // middle to middle
    expect(count("loose")).toBe("1"); // the one on the table is on no pile
    expect(host.querySelector(".ct-center .big")!.textContent).toBe("A");
    expect(host.querySelector(".ct-center .sub")!.textContent).toBe("Saite 5");
  });
  it("without motion the card is readable at once", () => {
    ms = 0;
    table.piles(left(["a"]), right([]));
    expect(table.draw("a", A, "loose")).toBe(0);
    table.put("solid");
    table.react(true);
    expect(motion.moves).toHaveLength(0);
    expect(host.querySelector(".ct-center .big")).toBeNull();
  });
  it("less motion wished for by the system: none, whatever is set", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") }));
    table.piles(left(["a"]), right([]));
    expect(table.draw("a", A, "loose")).toBe(0);
    expect(motion.moves).toHaveLength(0);
    vi.unstubAllGlobals();
  });
  it("settle ends the draw; with nothing moving it does nothing", () => {
    table.settle();
    table.piles(left(["a"]), right([]));
    table.draw("a", A, "loose");
    table.settle();
    expect(motion.moves[0].done).toBe(true);
    table.settle();
  });
  it("a card counts on its pile once it has landed", async () => {
    table.piles(left(["a", "b"]), right(["x"]));
    table.draw("a", A, "loose");
    table.put("solid");
    table.piles(left(["b"]), right(["x", "a"]));
    expect(count("solid")).toBe("1");
    await motion.finishAll();
    expect(count("solid")).toBe("2");
    expect(host.querySelector(".ct-fly")).toBeNull();
  });
  it("the same card drawn again straight away keeps the count right", async () => {
    table.piles(left(["a"]), right([]));
    for (let i = 0; i < 3; i++) {
      table.draw("a", A, "loose");
      expect(count("loose")).toBe("0");
      table.put("loose");
      expect(count("loose")).toBe("0");
    }
    await motion.finishAll();
    expect(count("loose")).toBe("1");
  });
  it("a card that belongs to no pile any more lands without changing a count", async () => {
    table.piles(left(["a", "b"]), right([]));
    table.draw("a", A, "loose");
    table.put("loose");
    table.piles(left(["b", "c"]), right([]));
    expect(count("loose")).toBe("2");
    await motion.finishAll();
    expect(count("loose")).toBe("2");
  });
  it("filed cards lie face down, and flying ones are hidden from screen readers", async () => {
    table.piles(left(["a"]), right([]));
    table.draw("a", { ...A, note: "in 14 Tagen", mark: "ok" }, "loose");
    table.put("solid");
    table.piles(left([]), right(["a"]));
    expect(host.querySelector(".ct-fly")!.getAttribute("aria-hidden")).toBe("true");
    expect(JSON.stringify(motion.cards().at(-1)!.frames.at(-1))).toContain("rotateY(-180deg)");
    await motion.finishAll();
    expect(host.querySelector('[data-pile] .front')).toBeNull();
  });
  it("changes the card in place: the accidental, then the answer", () => {
    table.piles(left(["a"]), right([]));
    table.draw("a", { kind: "Welcher Ton?", big: "?" }, "loose");
    table.face({ kind: "Welcher Ton?", big: "♭ _" });
    expect(host.querySelector(".ct-center .big")!.textContent).toBe("♭ _");
    table.face({ big: "B♭", note: "noch einmal", mark: "bad" });
    expect(host.querySelector(".ct-center .front")!.classList.contains("bad")).toBe(true);
    expect(host.querySelector(".ct-center .card-note")!.textContent).toBe("noch einmal");
    expect(motion.cards()).toHaveLength(1);
  });
  it("cover takes the question out of the document, uncovering brings it back", () => {
    table.piles(left(["a"]), right([]));
    table.draw("a", A, "loose");
    table.cover(true);
    expect(host.querySelector(".ct-center")!.textContent).toBe("");
    expect(host.querySelector(".ct-center .ct-card")).not.toBeNull();
    expect(host.querySelector(".ct-center .front")).not.toBeNull(); // blank: it shows until the card has turned half way
    expect(table.cover(false)).toBeCloseTo(147);
    expect(host.querySelector(".ct-center .big")!.textContent).toBe("A");
  });
  it("clear takes the card away without a move; calls without a card do nothing", () => {
    table.piles(left(["a"]), right([]));
    table.draw("a", A, "loose");
    table.clear();
    expect(host.querySelector(".ct-card")).toBeNull();
    expect(count("loose")).toBe("1");
    const before = motion.moves.length;
    table.put("solid");
    table.face(A);
    table.react(false);
    expect(table.cover(true)).toBe(0);
    expect(table.cover(false)).toBe(0);
    expect(motion.moves).toHaveLength(before);
    expect(host.querySelector(".ct-card")).toBeNull();
  });
  it("an unlocked card goes from pile to pile", async () => {
    table.piles(left(["a"], 10), right([]));
    table.deal("stock", "loose");
    expect(host.querySelectorAll(".ct-fly")).toHaveLength(1);
    await motion.finishAll();
    expect(host.querySelector(".ct-fly")).toBeNull();
  });
  it("a quick run leaves nothing behind", async () => {
    const cards = ids(20);
    table.piles(left(cards), right([]));
    cards.forEach((id, i) => {
      table.draw(id, A, "loose");
      table.put("solid");
      table.piles(left(cards.slice(i + 1)), right(cards.slice(0, i + 1)));
    });
    await motion.finishAll();
    expect(host.querySelector(".ct-fly")).toBeNull();
    expect([count("loose"), count("solid")]).toEqual(["0", "20"]);
  });
  it("dispose during a flight: the copies go, a late landing changes nothing", async () => {
    table.piles(left(["a"]), right([]));
    table.draw("a", A, "loose");
    table.put("solid");
    table.dispose();
    expect(document.querySelector(".ct-fly")).toBeNull();
    await motion.finishAll();
    expect(host.innerHTML).toBe("");
  });
});
