// Practice-time overview across all tools: totals, last 30 days, time per tool and every logged phase by day.
import { durationText } from "../shared/fmt";
import { ICON } from "../shared/icons";
import { t } from "./i18n";
import { byTool, dayStart, type Interval, removeEntry, totalsByTool, updateEntry } from "./practice";
import { dayBars, keyInfo, lastDays, sumMs, toolName, toolSplit } from "./practice-view";
import type { ShellPage } from "./types";

const PAGE_SIZE_DAYS = 14;
let rerenderShown = 0; // days that were open before an edit re-rendered the page
const icon = (d: string) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON_EDIT = icon(`<path d="M10.5 2.5l3 3L6 13H3v-3z"/>`);
const ICON_DEL = icon(`<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 9h6l.5-9"/>`);

/** Back link and title of a shell page. */
export const pageHead = (title: string) => `<a class="back" href="#/">${ICON.arrowLeft} ${t().back}</a><h1>${title}</h1>`;

export const practicePage: ShellPage = (root, ctx) => {
  const tr = t();
  const tp = tr.time;
  const practice = ctx.whole.shared.practice;
  const log = practice.log;
  const now = Date.now();
  root.innerHTML = pageHead(tp.title);
  if (!log.length) {
    root.insertAdjacentHTML("beforeend", `<div class="empty-state"><p class="empty">${tp.empty}</p><a class="button primary" href="#/">${tp.emptyAction}</a></div>`);
    return;
  }
  const k = keyInfo(ctx.tools, log);
  const days30 = lastDays(log, 30, now, k.keys);
  const from = (n: number) => days30[30 - n].from;
  const total = (a: number) => durationText(sumMs(totalsByTool(log, a, now + 1)));
  const stats = { today: total(from(1)), d7: total(from(7)), d30: total(from(30)), all: total(0) } as Record<string, string>;
  const perTool = byTool(totalsByTool(log, 0, now + 1));
  const maxTool = Math.max(1, ...Object.values(perTool));
  const ranked = Object.keys(perTool).sort((a, b) => perTool[b] - perTool[a]);

  root.insertAdjacentHTML("beforeend", `
    <section class="stats-row">${Object.keys(stats).map((s) => `<div class="stat"><span class="stat-label">${tp.stats[s]}</span><span class="stat-fig" data-stat="${s}">${stats[s]}</span></div>`).join("")}</section>
    <section class="practice"><div class="practice-head"><h2>${tp.last30}</h2></div>${dayBars(days30, k)}<div class="split">${toolSplit(totalsByTool(log, from(30), now + 1, k.keys), k)}</div></section>
    <h2>${tp.byTool}</h2>
    <section class="bytool" data-bytool>${ranked.map((id) => `<div class="bytool-row"><span>${toolName(ctx.tools, id)} ${durationText(perTool[id])}</span><span class="bytool-bar"><span style="background:${id === "shell" ? "var(--tool-other)" : "var(--accent)"};width:${((perTool[id] / maxTool) * 100).toFixed(1)}%"></span></span></div>`).join("")}</section>
    <h2>${tp.log}</h2>
    <section class="log" data-log></section>
    <p class="actions"><button type="button" data-older>${tp.older}</button></p>`);

  // newest day first; each day lists its phases with start–end, tool and length
  const byDay = new Map<number, Interval[]>();
  for (const iv of [...log].sort((a, b) => b.start - a.start)) {
    const d = dayStart(iv.start);
    byDay.set(d, [...(byDay.get(d) ?? []), iv]);
  }
  const dayKeys = [...byDay.keys()];
  const time = (ts: number) => new Date(ts).toLocaleTimeString(tr.locale, { hour: "2-digit", minute: "2-digit" });
  const logEl = root.querySelector<HTMLElement>("[data-log]")!;
  const olderBtn = root.querySelector<HTMLButtonElement>("[data-older]")!;
  let shown = 0;
  const keep = rerenderShown;
  rerenderShown = 0;
  // every rendered row knows its phase object; edits change it in place, deletes remove it from the log
  const rowIv: Interval[] = [];
  const pe = tp.edit;
  const rowHtml = (e: Interval) => `<span class="log-time">${time(e.start)}–${time(e.end)}</span><span><span class="dot" style="background:${k.color(e.tool)}"></span> ${k.label(e.tool)}</span><span class="log-len">${durationText(e.end - e.start)}</span>
    <span class="log-actions"><button type="button" class="icon-btn" data-edit aria-label="${pe.edit}" title="${pe.edit}">${ICON_EDIT}</button><button type="button" class="icon-btn" data-del aria-label="${pe.del}" title="${pe.del}">${ICON_DEL}</button></span>`;
  const hhmm = (ts: number) => { const d = new Date(ts); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const at = (day: number, v: string) => { const [h, m] = v.split(":").map(Number); const d = new Date(day); d.setHours(h, m, 0, 0); return d.getTime(); };
  const changed = () => {
    ctx.save();
    rerenderShown = shown;
    practicePage(root, ctx);
  };
  logEl.addEventListener("click", (ev) => {
    const btn = (ev.target as HTMLElement).closest("button");
    const row = btn?.closest<HTMLElement>("[data-entry]");
    if (!btn || !row) return;
    const iv = rowIv[Number(row.dataset.i)];
    if (btn.hasAttribute("data-del")) {
      if (confirm(pe.confirmDelete(`${time(iv.start)}–${time(iv.end)} · ${k.label(iv.tool)} · ${durationText(iv.end - iv.start)}`))) {
        removeEntry(practice, iv);
        changed();
      }
    } else if (btn.hasAttribute("data-edit")) {
      row.innerHTML = `<span class="log-edit" data-edit-form>
        <input type="time" data-start value="${hhmm(iv.start)}" aria-label="${pe.start}"> – <input type="time" data-end value="${hhmm(iv.end)}" aria-label="${pe.end}">
        <select data-tool aria-label="${pe.tool}">${k.keys.map((key) => `<option value="${key}"${key === iv.tool ? " selected" : ""}>${k.label(key)}</option>`).join("")}</select>
        <button type="button" class="primary" data-save>${pe.save}</button><button type="button" data-cancel>${pe.cancel}</button>
        <span class="log-error" data-edit-error role="alert"></span></span>`;
    } else if (btn.hasAttribute("data-cancel")) {
      row.innerHTML = rowHtml(iv);
    } else if (btn.hasAttribute("data-save")) {
      const day = dayStart(iv.start);
      const f = (sel: string) => row.querySelector<HTMLInputElement | HTMLSelectElement>(sel)!.value;
      try {
        updateEntry(practice, iv, { start: at(day, f("[data-start]")), end: at(day, f("[data-end]")), tool: f("[data-tool]") });
        changed();
      } catch {
        row.querySelector("[data-edit-error]")!.textContent = pe.badRange;
      }
    }
  });
  const more = () => {
    for (const d of dayKeys.slice(shown, shown + PAGE_SIZE_DAYS)) {
      const entries = byDay.get(d)!;
      const date = new Date(d).toLocaleDateString(tr.locale, { weekday: "short", day: "numeric", month: "numeric", year: "numeric" });
      logEl.insertAdjacentHTML("beforeend", `<div class="log-day"><div class="log-head"><span>${date}</span><span>${durationText(sumMs(totalsByTool(entries, d, d + 2 * 86_400_000)))}</span></div>
        ${entries.map((e) => `<div class="log-row" data-entry data-i="${rowIv.push(e) - 1}">${rowHtml(e)}</div>`).join("")}</div>`);
    }
    shown += PAGE_SIZE_DAYS;
    olderBtn.hidden = shown >= dayKeys.length;
  };
  olderBtn.addEventListener("click", more);
  more();
  while (shown < keep && shown < dayKeys.length) more(); // stay as far down as before an edit
};
