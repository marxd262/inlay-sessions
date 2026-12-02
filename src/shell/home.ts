// The start page: name and claim, the shared settings, one tile per tool and the Allgemein tile, then how much and
// on which days you practised (figures, the week per tool, the year as a calendar), and the backup reminder.
import { durationText, esc, kbd } from "../shared/fmt";
import { ICON } from "../shared/icons";
import { LANG_NAMES, NAMING_NAMES, t } from "./i18n";
import { logoMark } from "./logo";
import { periodTotals, streak, weekByTool, yearCells } from "./practice-stats";
import { dayBars, toolKeys, toolSplit } from "./practice-view";
import { storageUsage } from "./storage-stats";
import type { Lang, Naming, ShellCtx, ShellPage, Theme } from "./types";

const DAY_MS = 86_400_000;
const BACKUP_REMIND_DAYS = 14;
let removeKeys: (() => void) | undefined; // the current render's key listener
const CALENDAR_WEEKS = 26; // half a year; older ones are paged (styles.css has the same column count)
let calendarBack = 0; // windows back from the newest; a new render starts at the newest
const options = (names: Record<string, string>, cur: string) =>
  Object.entries(names).map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${n}</option>`).join("");

/** Three months as weeks (columns) of Monday…Sunday, month names over the weeks a month starts in, paged with ‹ ›. */
function yearHtml(ctx: ShellCtx, now: number): string {
  const th = t().home;
  const log = ctx.whole.shared.practice.log;
  const y = yearCells(log, now, { weeks: CALENDAR_WEEKS, back: calendarBack });
  const from = y.weeks[0][0].day;
  const to = y.weeks[y.weeks.length - 1][6].day;
  const older = log.some((i) => i.start < from);
  const span = (d: number, year: boolean) => new Date(d).toLocaleDateString(t().locale, { day: "numeric", month: "short", ...(year && { year: "numeric" }) });
  const date = (d: number) => new Date(d).toLocaleDateString(t().locale, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const months = y.weeks.map((w, i) => {
    const first = w.find((c) => new Date(c.day).getDate() === 1);
    // the first week names its month only when the second does not start one: two names would overlap
    const lead = i === 0 && !y.weeks[1]?.some((c) => new Date(c.day).getDate() === 1);
    return first || lead ? `<span style="grid-column:${i + 1}">${new Date((first ?? w[0]).day).toLocaleDateString(t().locale, { month: "short" })}</span>` : "";
  }).join("");
  const cells = y.weeks.flat().map((c) =>
    `<span data-cell data-level="${c.level}"${c.future ? " data-future" : ""}${c.future ? "" : ` title="${date(c.day)} · ${c.ms ? durationText(c.ms) : th.notPractised}"`}></span>`,
  ).join("");
  const summary = th.yearHead(y.days, y.longest);
  return `<section class="practice year-panel" data-calendar><div class="panel-head"><h2>${calendarBack ? `${span(from, false)} – ${span(to, true)}` : th.yearTitle}</h2><span data-year-head>${summary}</span>
      <span class="year-nav"><button type="button" class="icon-btn" data-year-prev aria-label="${th.olderMonths}"${older ? "" : " disabled"}>‹</button><button type="button" class="icon-btn" data-year-next aria-label="${th.newerMonths}"${calendarBack ? "" : " disabled"}>›</button></span></div>
    <div class="year-scroll"><div class="year-months" aria-hidden="true">${months}</div><div class="year" data-year role="img" aria-label="${summary}">${cells}</div></div>
    <div class="year-scale">${th.less} ${[0, 1, 2, 3, 4].map((l) => `<span data-level="${l}"></span>`).join("")} ${th.more}</div></section>`;
}

export const homePage: ShellPage = (root, ctx) => {
  const tr = t();
  const th = tr.home;
  const shared = ctx.whole.shared;
  const s = shared.settings;
  const log = shared.practice.log;
  const now = Date.now();
  calendarBack = 0;
  // nothing to back up until a tool has data or practice time was logged
  const hasData = log.length > 0 || ctx.tools.some((tool) => JSON.stringify(ctx.whole.tools[tool.id]) !== JSON.stringify(tool.data.defaults()));
  const backupAge = shared.lastExport === null ? null : Math.floor((now - shared.lastExport) / DAY_MS);
  const backupHint = hasData && (backupAge === null || backupAge >= BACKUP_REMIND_DAYS)
    ? `<p class="backup-hint"><a href="#/daten" data-backup-hint>${th.backupHint(backupAge)} · ${th.backupHintLink} →</a></p>`
    : "";
  const usage = storageUsage(ctx.whole, ctx.tools, typeof localStorage !== "undefined" ? localStorage : undefined);
  const p = periodTotals(log, now);
  const k = toolKeys(ctx.tools, log);
  const week = weekByTool(log, now).map((d) => ({ from: d.from, totals: d.byTool }));
  const weekTotals: Record<string, number> = {};
  for (const d of week) for (const [id, ms] of Object.entries(d.totals)) weekTotals[id] = (weekTotals[id] ?? 0) + ms;
  const input = s.input;
  const generalKey = ctx.tools.length + 1;
  const ts = tr.time.stats;
  const href = (tool: (typeof ctx.tools)[number]) => {
    const r = tool.resume?.(ctx.whole.tools[tool.id]);
    return `#/${tool.id}${r ? `/${r}` : ""}`;
  };

  root.innerHTML = `
    <header class="home-head">
      <h1 class="wordmark">${logoMark(24)}${tr.name}</h1>
      <section class="backup">
        <label class="pick">${th.language} <select data-lang>${options(LANG_NAMES, s.lang)}</select></label>
        <label class="pick">${th.naming} <select data-naming>${options(NAMING_NAMES, s.naming)}</select></label>
        <label class="pick">${th.theme} <select data-theme-select>${options(th.themes, s.theme)}</select></label>
      </section>
    </header>
    <div class="lede-row"><p class="lede">${tr.claim}</p>${backupHint}</div>
    ${ctx.storage !== "indexeddb" && usage > 0.8 ? `<p class="warn" role="alert"><a href="#/daten">${th.storageWarn(Math.round(usage * 100))}</a></p>` : ""}
    <nav class="tools home-tiles" aria-label="${th.tools}">
      ${ctx.tools.map((tool, i) => {
        const text = tool.text();
        const summary = tool.summary?.(ctx.whole.tools[tool.id], shared);
        return `<a class="tool" href="${href(tool)}" data-tool-tile aria-keyshortcuts="${i + 1}">
        <span class="tool-head">${tool.icon}<h2>${text.name}</h2><span class="tool-go">${ICON.arrowRight}</span><span class="tool-key">${kbd(String(i + 1))}</span></span>
        <p>${text.blurb}</p>
        ${summary ? `<span class="tool-piece piece-text">${summary}</span>` : ""}</a>`;
      }).join("")}
      <section class="general-tile" data-general-tile aria-labelledby="general-title">
        <h2 class="sr-only" id="general-title">${tr.general.title}</h2>
        <ul class="general-links">
          <li data-general="zeit"><a href="#/zeit" aria-keyshortcuts="${generalKey}"><span class="general-name">${tr.general.tabs.zeit}</span><span class="general-value">${th.clocks}</span></a></li>
          <li data-general="log"><a href="#/log"><span class="general-name">${tr.general.tabs.log}</span><span class="general-value">${th.entries(log.length)}</span></a></li>
          <li data-general="gitarre"><a href="#/gitarre"><span class="general-name">${tr.general.tabs.gitarre}</span><span class="general-value">${input.deviceLabel ? th.deviceChannel(esc(input.deviceLabel), input.channel) : th.notSetUp}</span></a></li>
          <li data-general="daten"><a href="#/daten"><span class="general-name">${tr.general.tabs.daten}</span><span class="general-value">${backupAge === null ? th.noBackup : th.backupAgo(backupAge)}</span></a></li>
        </ul>
      </section>
    </nav>
    <section class="stats-row home-stats">
      ${(["today", "d7", "d30"] as const).map((key) => `<div class="stat"><span class="stat-label">${ts[key]}</span><span class="stat-fig" data-stat="${key}">${durationText(p[key])}</span></div>`).join("")}
      <div class="stat"><span class="stat-label">${th.streak}</span><span class="stat-fig" data-stat="streak">${th.days(streak(log, now))}</span></div>
    </section>
    <div class="home-overview">
      <section class="practice" data-week><div class="panel-head"><h2>${th.week}</h2><span>${durationText(p.d7)}</span></div>${dayBars(week, k)}<div class="split" data-week-legend>${toolSplit(weekTotals, k)}</div></section>
      ${yearHtml(ctx, now)}
    </div>`;
  // ‹ › page the calendar; only its card is drawn again
  const bindCalendar = () => {
    const card = root.querySelector<HTMLElement>("[data-calendar]")!;
    const page = (d: number) => () => {
      calendarBack = Math.max(0, calendarBack + d);
      card.outerHTML = yearHtml(ctx, Date.now());
      bindCalendar();
    };
    card.querySelector("[data-year-prev]")!.addEventListener("click", page(1));
    card.querySelector("[data-year-next]")!.addEventListener("click", page(-1));
  };
  bindCalendar();

  const pick = <T extends string>(sel: string, set: (v: T) => void) =>
    root.querySelector<HTMLSelectElement>(sel)!.addEventListener("change", (e) => {
      set((e.target as HTMLSelectElement).value as T);
      ctx.save();
      ctx.onLocale(); // applies language, note names and design, and rebuilds the shared chrome
      homePage(root, ctx);
    });
  pick<Lang>("[data-lang]", (v) => (s.lang = v));
  pick<Naming>("[data-naming]", (v) => (s.naming = v));
  pick<Theme>("[data-theme-select]", (v) => (s.theme = v));

  // keys 1…n open the tools, as the mode keys did on NoteLearner's start page; n+1 opens Allgemein
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, select, textarea")) return;
    const n = Number(e.key);
    const tool = ctx.tools[n - 1];
    if (tool) location.hash = href(tool);
    else if (n === generalKey) location.hash = "#/zeit";
  };
  // one listener only, even when the page re-renders itself after a change (boot's cleanup knows the first render)
  removeKeys?.();
  window.addEventListener("keydown", onKey);
  removeKeys = () => window.removeEventListener("keydown", onKey);
  return () => {
    removeKeys?.();
    removeKeys = undefined;
  };
};
