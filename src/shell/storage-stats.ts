// How much space the whole state takes, by tool, and how long the space lasts at the recent pace.
import { emptyPractice } from "./practice";
import type { Tool, Whole } from "./types";
import { serializeWhole, STORAGE_KEY, STORAGE_LIMIT } from "./whole";

const WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

/** Serialized size (characters) split by practice time and each tool. */
export function storageBreakdown(w: Whole, tools: Tool[]) {
  const total = serializeWhole(w, tools).length;
  const practice = total - serializeWhole({ ...w, shared: { ...w.shared, practice: emptyPractice() } }, tools).length;
  const byTool: Record<string, number> = {};
  for (const tool of tools) if (tool.id in w.tools) byTool[tool.id] = JSON.stringify(tool.data.serialize(w.tools[tool.id])).length;
  const toolsSum = Object.values(byTool).reduce((a, b) => a + b, 0);
  return { total, practice, byTool, rest: Math.max(0, total - practice - toolsSum) };
}

/** Days until `limit` is reached at the pace of the last 30 days; null without recent activity. */
export function daysLeft(w: Whole, tools: Tool[], now: number, limit: number): number | null {
  const b = storageBreakdown(w, tools);
  const from = now - WINDOW_DAYS * DAY_MS;
  const log = w.shared.practice.log;
  const perEntry = log.length ? b.practice / log.length : 0;
  const recentPractice = log.filter((i) => i.start >= from).length * perEntry;
  const recentTools = tools.reduce((n, tool) => n + (tool.data.growth && tool.id in w.tools ? tool.data.growth(w.tools[tool.id], from) : 0), 0);
  const perDay = (recentPractice + recentTools) / WINDOW_DAYS;
  if (perDay <= 0) return null;
  return Math.max(0, limit - b.total) / perDay;
}

/** Share of the localStorage quota used: the state plus any other inlay-sessions.* keys (e.g. corrupt backups). */
export function storageUsage(w: Whole, tools: Tool[], storage?: Storage): number {
  let other = 0;
  for (let i = 0; storage && i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k !== STORAGE_KEY && k.startsWith(STORAGE_KEY)) other += k.length + (storage.getItem(k)?.length ?? 0);
  }
  return (serializeWhole(w, tools).length + other) / STORAGE_LIMIT;
}
