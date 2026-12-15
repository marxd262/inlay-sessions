// The floating tool bar: a slot per tool, one panel above it, and the collapsed pill. It knows no tool; tracker.ts
// gives it the practice time, the stopwatch and the timer. Built once, then only texts and hidden change: a redraw
// every second would take the focus.
import { icon, ICON } from "../shared/icons";

export type BarTool = {
  id: string;
  /** Label of the slot and of its panel. */
  name: string;
  icon: string;
  /** Beside the icon; null: at rest, the icon alone. */
  value(now: number): string | null;
  running(now: number): boolean;
  /** The button beside the value: pause or go on; look: another icon and label (the recorder's stop). */
  toggle?: { label: string; run(): void; look?(now: number): { label: string; icon: string } };
  /** Set as data-mark on the slot, for its own colour (recording). */
  mark?(now: number): string | null;
  /** Fills the panel once; returns what updates it and what to do when it closes. */
  panel(el: HTMLElement, close: () => void): { update?(now: number): void; close?(): void };
};

const PLAY = icon(`<path d="M5 3.5v9l7-4.5z"/>`);
const PAUSE = icon(`<path d="M5.5 3.5v9M10.5 3.5v9"/>`);

export function createBar(o: {
  label: string;
  collapse: string;
  expand: string;
  /** The first slot, which always has a value; rest: what the collapsed bar says when nothing runs. */
  lead: { tool: BarTool; word: string; rest(now: number): string };
  tools: BarTool[];
  collapsed: () => boolean;
  setCollapsed: (v: boolean) => void;
}) {
  const all = [o.lead.tool, ...o.tools];
  const el = document.createElement("div");
  el.className = "tool-bar";
  el.setAttribute("role", "region");
  el.setAttribute("aria-label", o.label);
  const slot = (t: BarTool) => `<span class="tb-slot${t === o.lead.tool ? " tb-lead" : ""}" data-slot="${t.id}">
      <button type="button" data-open title="${t.name}" aria-expanded="false">${t === o.lead.tool ? `<span class="tb-dot"></span><span class="tb-word">${o.lead.word}</span>` : t.icon}<span class="tb-value" data-value hidden></span></button>${t.toggle ? `<button type="button" class="tb-toggle" data-toggle aria-label="${t.toggle.label}" hidden></button>` : ""}</span>`.replace(/>\s+</g, "><");
  el.innerHTML = `<div class="tb-panel" data-panel role="group" hidden></div>
    <div class="tb-row">${slot(o.lead.tool)}<span class="tb-sep"></span>${o.tools.map(slot).join("")}<span class="tb-sep"></span><button type="button" class="tb-toggle" data-collapse>${ICON.pin}</button></div>
    <button type="button" class="tb-pill" data-pill aria-expanded="false" title="${o.expand}"></button>`;
  document.body.appendChild(el);
  const $ = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const panel = $("[data-panel]");
  type Open = { tool: BarTool } & ReturnType<BarTool["panel"]>;
  let open: Open | null = null;
  let over = false; // the mouse is on the bar
  /** Collapsed, the bar shows itself while the mouse is on it or a panel is open. */
  const peek = () => el.classList.toggle("peek", o.collapsed() && (over || !!open));

  const opener = (id: string) => $(`[data-slot="${id}"] [data-open]`);
  // only what changed: an icon replaced between press and release would swallow the click
  const written = new WeakMap<Element, string>();
  const put = (e: Element, html: string) => {
    if (written.get(e) === html) return;
    written.set(e, html);
    e.innerHTML = html;
  };

  function update(now: number) {
    let values = 0;
    for (const t of all) {
      const s = $(`[data-slot="${t.id}"]`), v = t.value(now), running = t.running(now);
      const val = s.querySelector<HTMLElement>("[data-value]")!, btn = s.querySelector<HTMLElement>("[data-toggle]");
      if (v !== null && t !== o.lead.tool) values++;
      val.hidden = v === null;
      put(val, v ?? "");
      s.classList.toggle("running", running);
      const mark = t.mark?.(now) ?? null;
      if (mark === null) delete s.dataset.mark;
      else s.dataset.mark = mark;
      opener(t.id).setAttribute("aria-label", v === null ? t.name : `${t.name}, ${v}`);
      if (btn) {
        btn.hidden = v === null;
        const look = t.toggle!.look?.(now);
        put(btn, look?.icon ?? (running ? PAUSE : PLAY));
        btn.setAttribute("aria-label", look?.label ?? t.toggle!.label);
      }
    }
    el.dataset.values = String(values); // narrow screens make room by it
    el.dataset.running = String(o.tools.filter((t) => t.running(now)).length);
    const going = all.filter((t) => t.running(now));
    put($("[data-pill]"), `${going.length ? going.map((t) => `${t.icon}<span>${t.value(now)}</span>`).join(" · ") : `<span>${o.lead.rest(now)}</span>`}${ICON.pin}`);
    const c = o.collapsed(), fold = $("[data-collapse]");
    el.classList.toggle("collapsed", c);
    fold.title = c ? o.expand : o.collapse;
    fold.setAttribute("aria-label", fold.title);
    open?.update?.(now);
  }
  function show(t: BarTool | null) {
    const was = open;
    open = null;
    was?.close?.();
    panel.replaceChildren();
    panel.hidden = !t;
    for (const x of all) opener(x.id).setAttribute("aria-expanded", String(x === t));
    if (!t) return void peek();
    panel.setAttribute("aria-label", t.name);
    panel.innerHTML = `<h2>${t.name}</h2><div class="tb-body"></div>`;
    const mine: Open = { tool: t };
    open = mine;
    Object.assign(mine, t.panel(panel.querySelector<HTMLElement>(".tb-body")!, () => open === mine && show(null)));
    mine.update?.(Date.now());
  }
  const collapse = (v: boolean) => {
    over = false; // the mouse is still there, but it asked for this
    o.setCollapsed(v);
    show(null);
    update(Date.now());
    if (el.contains(document.activeElement) || document.activeElement === document.body) $(v ? "[data-pill]" : "[data-collapse]").focus();
  };

  for (const t of all) {
    opener(t.id).addEventListener("click", () => show(open?.tool === t ? null : t));
    $(`[data-slot="${t.id}"]`).querySelector("[data-toggle]")?.addEventListener("click", () => t.toggle!.run());
  }
  // the pin: in, the bar stays; out, it only peeks. Just stuck in, it must not lift again under the same hover
  const pin = $("[data-collapse]");
  pin.addEventListener("click", () => {
    collapse(!o.collapsed());
    pin.toggleAttribute("data-settled", !o.collapsed());
  });
  pin.addEventListener("pointerleave", () => pin.removeAttribute("data-settled"));
  $("[data-pill]").addEventListener("click", () => collapse(false));
  // only a mouse: a touch enters too, and would then press what has just appeared under the finger
  el.addEventListener("pointerenter", (e) => {
    over = e.pointerType === "mouse";
    peek();
  });
  el.addEventListener("pointerleave", () => {
    over = false;
    peek();
  });
  // after the mouse the focus goes back to the page: Space is the exercise's key
  el.addEventListener("click", (e) => {
    if (e.detail !== 0 && el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  });
  // with the keyboard in the bar, Space and Enter are the button's alone (pages listen on document and window)
  el.addEventListener("keydown", (e) => (e.key === " " || e.key === "Enter") && e.stopPropagation());
  // the Esc that closes the panel is used up, like the settings menu's
  const onKey = (e: KeyboardEvent) => {
    if (!open || e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    const back = el.contains(document.activeElement) ? opener(open.tool.id) : null;
    show(null);
    back?.focus();
  };
  const onDown = (e: Event) => open && !el.contains(e.target as Node) && show(null);
  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onDown, true);
  el.addEventListener("animationend", (e) => !panel.contains(e.target as Node) && el.classList.remove("flash"));

  return {
    el,
    update,
    close: () => show(null),
    /** One short attention pulse. */
    flash() {
      el.classList.remove("flash");
      void el.offsetWidth; // restart the animation if it is still running
      el.classList.add("flash");
    },
    destroy() {
      show(null);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      el.remove();
    },
  };
}
