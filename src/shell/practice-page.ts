// Allgemein › Übungszeit: totals, the last 30 days per tool and the time per tool; the entries are on the log page.
import { durationText } from "../shared/fmt";
import { generalHead } from "./general";
import { t } from "./i18n";
import { byTool, totalsByTool } from "./practice";
import { periodTotals, toolColor } from "./practice-stats";
import { dayBars, keyInfo, lastDays, toolKeys, toolName, toolSplit } from "./practice-view";
import type { ShellPage, Tool, Whole } from "./types";

/** The four figures of a practice log, with data-stat hooks. */
export function statsRow(p: ReturnType<typeof periodTotals>): string {
  const ts = t().time.stats;
  return `<section class="stats-row">${(["today", "d7", "d30", "all"] as const).map((k) => `<div class="stat"><span class="stat-label">${ts[k]}</span><span class="stat-fig" data-stat="${k}">${durationText(p[k])}</span></div>`).join("")}</section>`;
}

export const practicePage: ShellPage = (root, ctx) => {
  const tp = t().time;
  const log = ctx.whole.shared.practice.log;
  const now = Date.now();
  root.innerHTML = generalHead("zeit");
  if (!log.length) {
    root.insertAdjacentHTML("beforeend", `<div class="empty-state"><p class="empty">${tp.empty}</p><a class="button primary" href="#/">${tp.emptyAction}</a></div>`);
    return;
  }
  const k = toolKeys(ctx.tools, log);
  const days30 = lastDays(log, 30, now, []).map((d) => ({ from: d.from, totals: byTool(d.totals) }));
  const perTool = byTool(totalsByTool(log, 0, now + 1));
  const maxTool = Math.max(1, ...Object.values(perTool));
  const ranked = Object.keys(perTool).sort((a, b) => perTool[b] - perTool[a]);
  const last30 = byTool(totalsByTool(log, days30[0].from, now + 1));

  root.insertAdjacentHTML("beforeend", `
    ${statsRow(periodTotals(log, now))}
    <section class="practice"><div class="practice-head"><h2>${tp.last30}</h2></div>${dayBars(days30, k)}<div class="split">${toolSplit(last30, k)}</div></section>
    <h2>${tp.byTool}</h2>
    <section class="bytool" data-bytool>${ranked.map((id) => `<div class="bytool-row"><span>${toolName(ctx.tools, id)} ${durationText(perTool[id])}</span><span class="bytool-bar"><span style="background:${toolColor(ctx.tools, id)};width:${((perTool[id] / maxTool) * 100).toFixed(1)}%"></span></span></div>`).join("")}</section>
    <p class="actions"><a href="#/log">${tp.toLog}</a></p>`);
};

/** One tool's practice time, offered to its pages through ToolCtx.practiceView: by area, editing stays in the log. */
export function renderToolPractice(el: HTMLElement, whole: Whole, tools: Tool[], toolId: string): void {
  const tp = t().time;
  const mine = (key: string) => key.startsWith(`${toolId}.`);
  const log = whole.shared.practice.log.filter((i) => mine(i.tool));
  const now = Date.now();
  const k = keyInfo(tools.filter((tool) => tool.id === toolId), log);
  k.keys = k.keys.filter(mine);
  // inside the tool the area alone names it ("Karten", not "Inlay Notes · Karten")
  const areas = tools.find((tool) => tool.id === toolId)?.text().areas ?? {};
  k.label = (key) => areas[key.split(".")[1]] ?? key.split(".")[1];
  const days30 = lastDays(log, 30, now, k.keys);
  el.innerHTML = `${statsRow(periodTotals(log, now))}
    <section class="practice"><div class="practice-head"><h2>${tp.last30}</h2></div>${dayBars(days30, k)}<div class="split">${toolSplit(totalsByTool(log, days30[0].from, now + 1, k.keys), k)}</div></section>
    <p class="actions"><a href="#/log">${tp.toLog}</a></p>`;
}
