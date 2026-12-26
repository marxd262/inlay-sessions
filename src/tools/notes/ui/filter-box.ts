// The free practice's filter box: a quick choice and single notes, the strings, and how many cards fit.
import { type Instrument, isNatural, NATURAL_PCS, stringNumber } from "../../../shared/instrument";
import { ACCIDENTAL_PCS, ALL_PCS, type CardFilter, toggled } from "../core/filter";
import { label, t } from "./i18n";

const QUICK = { all: ALL_PCS, naturals: NATURAL_PCS, accidentals: ACCIDENTAL_PCS };
type Quick = keyof typeof QUICK;
const same = (a: number[], b: number[]) => a.join() === b.join(); // both sorted

export function createFilterBox(inst: Instrument, settings: { filter: CardFilter }, onChange: () => void): { el: HTMLElement; count(n: number): void } {
  const tr = t();
  const tf = tr.filter;
  const allStrings = inst.strings.map((_, i) => i);
  const noteName = (pc: number) => (isNatural(pc) ? label(pc, "sharp") : `${label(pc, "sharp")}/${label(pc, "flat")}`);
  const el = document.createElement("div");
  el.className = "filter-box";
  el.dataset.filter = "";
  el.innerHTML = `
    <div class="filter-row" role="group" aria-label="${tf.notes}"><span class="filter-label">${tf.notes}</span>
      <span class="inseg">${(Object.keys(QUICK) as Quick[]).map((q) => `<button type="button" data-quick="${q}">${tf[q]}</button>`).join("")}</span>
      <span class="filter-picks">${ALL_PCS.map((pc) => `<button type="button" class="filter-pick" data-pc="${pc}">${noteName(pc)}</button>`).join("")}</span></div>
    <div class="filter-row" role="group" aria-label="${tf.strings}"><span class="filter-label">${tf.strings}</span>
      <span class="filter-picks"><button type="button" class="filter-pick" data-strings-all>${tf.all}</button>${allStrings
        .map((s) => `<button type="button" class="filter-pick" data-string="${s}" aria-label="${tr.string(stringNumber(inst, s))}">${stringNumber(inst, s)}</button>`)
        .join("")}</span>
      <span class="filter-count" data-filter-count></span></div>`;

  const render = () => {
    const { pcs, strings } = settings.filter;
    for (const b of el.querySelectorAll("button")) {
      const { quick, pc, string } = b.dataset;
      const single = pc ?? string; // one note or one string; otherwise a quick choice
      const list = pc !== undefined ? pcs : strings;
      const on = single !== undefined ? list.includes(Number(single)) : quick ? same(pcs, QUICK[quick as Quick]) : same(strings, allStrings);
      b.setAttribute("aria-pressed", String(on));
      b.disabled = single !== undefined && on && list.length === 1; // the last one stays, like the last card type
    }
  };
  el.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b) return;
    const { quick, pc, string } = b.dataset;
    const { pcs, strings } = settings.filter;
    const next: CardFilter = {
      pcs: quick ? [...QUICK[quick as Quick]] : pc !== undefined ? toggled(pcs, Number(pc)) : pcs,
      strings: string !== undefined ? toggled(strings, Number(string)) : b.hasAttribute("data-strings-all") ? allStrings : strings,
    };
    if (same(next.pcs, pcs) && same(next.strings, strings)) return; // nothing new: a running question stays
    settings.filter = next;
    render();
    onChange();
  });
  render();
  return { el, count: (n) => void (el.querySelector("[data-filter-count]")!.textContent = tf.cards(n)) };
}
