// Practice-time views for any tool: day bars and splits keyed by "<tool>.<area>" (or "shell").
import { durationText } from "../shared/fmt";
import { t } from "./i18n";
import { dayStart, type Interval, totalsByTool } from "./practice";
import { toolColor } from "./practice-stats";
import type { Tool } from "./types";

const DAY_MS = 86_400_000;

export const sumMs = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/** Which practice keys exist, in display order (tools as registered, their areas as named), and how to show them. */
export type Keys = { keys: string[]; label(key: string): string; color(key: string): string };

export function keyInfo(tools: Tool[], log: Interval[] = []): Keys {
  const known = tools.flatMap((tool) => Object.keys(tool.text().areas ?? {}).map((a) => `${tool.id}.${a}`));
  const keys = [...new Set([...known, "shell", ...log.map((i) => i.tool)])];
  return {
    keys,
    label(key) {
      if (key === "shell") return t().shellArea;
      const [id, area] = key.split(".");
      const text = tools.find((tool) => tool.id === id)?.text();
      return text ? `${text.name} · ${text.areas?.[area] ?? area}` : key;
    },
    // an area colour where the design has one (e.g. --tool-drill), else the neutral one
    color: (key) => (key === "shell" ? "var(--tool-other)" : `var(--tool-${key.split(".")[1]}, var(--tool-other))`),
  };
}

/** Keys per tool (not per area): registered tools in order, then time outside tools, then unknown ids. */
export function toolKeys(tools: Tool[], log: Interval[]): Keys {
  const ids = [...new Set([...tools.map((tool) => tool.id), "shell", ...log.map((i) => i.tool.split(".")[0])])];
  return { keys: ids, label: (id) => toolName(tools, id), color: (id) => toolColor(tools, id) };
}

/** Name of a tool id for totals per tool ("shell" → the app name). */
export const toolName = (tools: Tool[], id: string) => (id === "shell" ? t().shellArea : tools.find((tool) => tool.id === id)?.text().name ?? id);

/** The last n days ending today, each with its totals per key. */
export function lastDays(log: Interval[], n: number, now: number, keys: readonly string[]) {
  const today = dayStart(now);
  return Array.from({ length: n }, (_, i) => {
    const from = dayStart(today - (n - 1 - i) * DAY_MS + DAY_MS / 2); // DST-safe: aim at the middle of the day
    const to = i === n - 1 ? now + 1 : dayStart(from + DAY_MS + DAY_MS / 2);
    return { from, totals: totalsByTool(log, from, to, keys) };
  });
}

/** Stacked day bars, one colour per key; label is the weekday (7 days) or the day of month (longer). */
export function dayBars(days: ReturnType<typeof lastDays>, k: Keys): string {
  const max = Math.max(30 * 60_000, ...days.map((d) => sumMs(d.totals)));
  const short = days.length <= 7;
  return `<div class="days${short ? "" : " days-long"}" style="grid-template-columns: repeat(${days.length}, 1fr)">${days
    .map((d) => {
      const date = new Date(d.from);
      const name = t().days[date.getDay()];
      const used = k.keys.filter((key) => d.totals[key]);
      const tip = [short ? name : `${name} ${date.toLocaleDateString(t().locale, { day: "numeric", month: "numeric" })}`,
        ...(used.length ? used.map((key) => `${k.label(key)} ${durationText(d.totals[key])}`) : ["0 min"])].join(" · ");
      const segs = used
        .map((key) => `<span class="seg" style="background:${k.color(key)};height:${((d.totals[key] / max) * 100).toFixed(1)}%"></span>`)
        .join("");
      return `<div class="day" data-day title="${tip}"><div class="stack">${segs}</div><span class="day-label">${short ? name : date.getDate()}</span></div>`;
    })
    .join("")}</div>`;
}

/** "● Notes · Karten 24 min  ● Notes · Drill 40 min" for every key with time. */
export function toolSplit(totals: Record<string, number>, k: Keys): string {
  return k.keys
    .filter((key) => totals[key])
    .map((key) => `<span class="split-item"><span class="dot" style="background:${k.color(key)}"></span>${k.label(key)} ${durationText(totals[key])}</span>`)
    .join("");
}
