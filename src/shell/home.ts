// The start page: name and claim, the shared settings, one tile per tool, this week's practice time and the
// backup reminder for everything.
import { durationText, kbd } from "../shared/fmt";
import { ICON } from "../shared/icons";
import { LANG_NAMES, NAMING_NAMES, t } from "./i18n";
import { logoMark } from "./logo";
import { dayStart, totalsByTool } from "./practice";
import { sumMs } from "./practice-view";
import { storageUsage } from "./storage-stats";
import type { Lang, Naming, ShellPage, Theme } from "./types";

const DAY_MS = 86_400_000;
const BACKUP_REMIND_DAYS = 14;
let removeKeys: (() => void) | undefined; // the current render's key listener
const options = (names: Record<string, string>, cur: string) =>
  Object.entries(names).map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${n}</option>`).join("");

export const homePage: ShellPage = (root, ctx) => {
  const tr = t();
  const th = tr.home;
  const shared = ctx.whole.shared;
  const s = shared.settings;
  const now = Date.now();
  // nothing to back up until a tool has data or practice time was logged
  const hasData = shared.practice.log.length > 0 || ctx.tools.some((tool) => JSON.stringify(ctx.whole.tools[tool.id]) !== JSON.stringify(tool.data.defaults()));
  const backupAge = shared.lastExport === null ? null : Math.floor((now - shared.lastExport) / DAY_MS);
  const backupHint = hasData && (backupAge === null || backupAge >= BACKUP_REMIND_DAYS)
    ? `<p class="backup-hint"><a href="#/daten" data-backup-hint>${th.backupHint(backupAge)} · ${th.backupHintLink} →</a></p>`
    : "";
  const usage = storageUsage(ctx.whole, ctx.tools, typeof localStorage !== "undefined" ? localStorage : undefined);
  const week = sumMs(totalsByTool(shared.practice.log, dayStart(now - 6 * DAY_MS), now + 1));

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
    <nav class="tools" aria-label="${th.tools}">
      ${ctx.tools.map((tool, i) => {
        const text = tool.text();
        const summary = tool.summary?.(ctx.whole.tools[tool.id], shared);
        return `<a class="tool" href="#/${tool.id}" data-tool-tile aria-keyshortcuts="${i + 1}">
        <span class="tool-head">${tool.icon}<h2>${text.name}</h2><span class="tool-go">${ICON.arrowRight}</span><span class="tool-key">${kbd(String(i + 1))}</span></span>
        <p>${text.blurb}</p>
        ${summary ? `<span class="tool-piece piece-text">${summary}</span>` : ""}</a>`;
      }).join("")}
    </nav>
    <section class="practice"><p>${th.week} <strong data-week>${durationText(week)}</strong> · <a href="#/zeit">${th.time} →</a> · <a href="#/daten">${th.data} →</a></p></section>`;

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

  // keys 1…n open the tools, as the mode keys did on NoteLearner's start page
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.("input, select, textarea")) return;
    const tool = ctx.tools[Number(e.key) - 1];
    if (tool) location.hash = `#/${tool.id}`;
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
