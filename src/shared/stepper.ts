// A number field as one joined control (the old metronome's "joined stepper"): −5 − [value] ▾ [extra] + +5, an
// optional range slider under it, and a quick list of common values. A general building block; its CSS lives in
// shared/styles.css (.stepper, .quick-pop).

/** The common values, plus the current one where it is not among them, in order. */
const quickValues = (presets: number[], current: number) => (presets.includes(current) ? [...presets] : [...presets, current]).sort((a, b) => a - b);

let uid = 0;
let openPop: { close(): void; pop: HTMLElement } | null = null;

export type StepperOpts = {
  id: string;
  label: string;
  value: number;
  /** Every value passes through here (rounding, limits, fallback). */
  clamp: (v: number) => number;
  /** Button steps, e.g. [1, 5]: −5 −1 … +1 +5. */
  steps: number[];
  decimals?: number;
  quick?: number[];
  quickLabel?: string;
  range?: { min: number; max: number };
  /** An extra button inside the group, e.g. tap tempo. */
  extra?: { label: string; title: string; onClick: () => void };
  onChange: (v: number) => void;
};

const minus = (n: number) => `−${n === 1 ? "" : n}`;
const plus = (n: number) => `+${n === 1 ? "" : n}`;

export function stepper(o: StepperOpts) {
  const id = `${o.id}-${++uid}`;
  const el = document.createElement("div");
  el.className = "field";
  const down = [...o.steps].sort((a, b) => b - a), up = [...o.steps].sort((a, b) => a - b);
  el.innerHTML = `<label for="${id}">${o.label}</label>
    <div class="stepper" role="group" aria-labelledby="${id}-l">
      ${down.map((s) => `<button type="button" data-step="-${s}" aria-label="${o.label} −${s}">${minus(s)}</button>`).join("")}
      <input id="${id}" type="number" inputmode="decimal" step="${o.decimals ? 10 ** -o.decimals : 1}">
      ${o.quick ? `<button type="button" data-quick aria-haspopup="listbox" aria-expanded="false" aria-label="${o.quickLabel ?? ""}">▾</button>` : ""}
      ${o.extra ? `<button type="button" data-extra title="${o.extra.title}">${o.extra.label}</button>` : ""}
      ${up.map((s) => `<button type="button" data-step="${s}" aria-label="${o.label} +${s}">${plus(s)}</button>`).join("")}
    </div>
    ${o.range ? `<input type="range" min="${o.range.min}" max="${o.range.max}" step="${o.decimals ? 10 ** -o.decimals : 1}" aria-label="${o.label}">` : ""}`;
  el.querySelector(".stepper")!.setAttribute("aria-labelledby", `${id}-l`);
  el.querySelector("label")!.id = `${id}-l`;
  const input = el.querySelector<HTMLInputElement>("input[type=number]")!;
  const range = el.querySelector<HTMLInputElement>("input[type=range]");
  let value = o.clamp(o.value);
  const show = () => {
    input.value = String(value);
    if (range) range.value = String(value);
  };
  const commit = (v: number) => {
    value = o.clamp(v);
    show();
    o.onChange(value);
  };
  show();
  for (const b of el.querySelectorAll<HTMLButtonElement>("[data-step]"))
    b.addEventListener("click", () => commit(Math.round((value + Number(b.dataset.step)) * 1e6) / 1e6));
  input.addEventListener("change", () => commit(Number(input.value)));
  range?.addEventListener("input", () => commit(Number(range.value)));
  el.querySelector<HTMLButtonElement>("[data-extra]")?.addEventListener("click", () => o.extra!.onClick());

  const quickBtn = el.querySelector<HTMLButtonElement>("[data-quick]");
  quickBtn?.addEventListener("click", () => {
    openPop?.close();
    const pop = document.createElement("div");
    pop.className = "quick-pop";
    pop.dataset.quickPop = "";
    pop.setAttribute("role", "listbox");
    pop.setAttribute("aria-label", o.quickLabel ?? o.label);
    pop.innerHTML = quickValues(o.quick!, value)
      .map((v) => `<button type="button" role="option" data-quick-value="${v}" aria-selected="${v === value}">${v}</button>`)
      .join("");
    el.querySelector(".stepper")!.append(pop);
    quickBtn.setAttribute("aria-expanded", "true");
    const close = () => {
      pop.remove();
      quickBtn.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", outside, true);
      if (openPop === handle) openPop = null;
    };
    const outside = (e: Event) => !pop.contains(e.target as Node) && e.target !== quickBtn && close();
    const handle = { close, pop };
    openPop = handle;
    document.addEventListener("pointerdown", outside, true);
    pop.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-quick-value]");
      if (!b) return;
      close();
      commit(Number(b.dataset.quickValue));
      quickBtn.focus();
    });
    // tabbing out closes it (a pointer outside is handled above; no target: a click that may still land in the list)
    pop.addEventListener("focusout", (e) => {
      const to = e.relatedTarget as Node | null;
      if (to && !pop.contains(to) && to !== quickBtn) close();
    });
    pop.addEventListener("keydown", (e) => {
      const items = [...pop.querySelectorAll<HTMLButtonElement>("button")], i = items.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "Escape") (e.preventDefault(), close(), quickBtn.focus());
      else if (e.key === "ArrowDown") (e.preventDefault(), items[Math.min(items.length - 1, i + 1)]?.focus());
      else if (e.key === "ArrowUp") (e.preventDefault(), items[Math.max(0, i - 1)]?.focus());
    });
    (pop.querySelector<HTMLButtonElement>('[aria-selected="true"]') ?? pop.querySelector("button"))?.focus();
  });

  return {
    el,
    input,
    /** Shows a value set elsewhere (tap tempo, arrow keys) without reporting it again. */
    set(v: number) {
      value = o.clamp(v);
      show();
    },
    get: () => value,
  };
}

/** A quick list is open (keyboard shortcuts of the page wait). */
export const quickListOpen = () => !!openPop?.pop.isConnected; // a list removed with its page does not count
