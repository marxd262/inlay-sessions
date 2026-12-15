// @vitest-environment happy-dom
// Robustness: an import (or a stored state) broken in many ways never crashes the app, normalises to a fixed point,
// and every start page and practice view still renders. Seeded, so a failure is reproducible.
import { afterEach, describe, expect, it } from "vitest";
import { bendsTool } from "../tools/bends/tool";
import { metronomeTool } from "../tools/metronome/tool";
import { timingTool } from "../tools/timing/tool";
import { notesTool } from "../tools/notes/tool";
import { homePage as notesHome } from "../tools/notes/ui/home";
import { vibratoTool } from "../tools/vibrato/tool";
import { homePage as vibratoHome } from "../tools/vibrato/ui/home";
import { progressPage as vibratoProgress } from "../tools/vibrato/ui/progress";
import { homePage } from "./home";
import { logPage } from "./log-page";
import { practicePage } from "./practice-page";
import { shellCtx } from "./testing/shell-ctx";
import type { Whole } from "./types";
import { defaultWhole, normalizeWhole, parseImport, serializeWhole } from "./whole";

const tools = [notesTool, vibratoTool, bendsTool, metronomeTool, timingTool];
const DAY = 86_400_000, NOW = Date.UTC(2026, 11, 2, 12);

/** A realistic backup: practice time in every tool, vibrato runs, Notes attempts, calibration. */
function sample(): unknown {
  const w = defaultWhole(tools);
  w.shared.settings.calibration = { inputType: "mic", floorRms: 0.003, latencySec: 0.012, bleed: { startSec: 0.01, endSec: 0.06 }, bleedMeasured: true, a4: 442 };
  for (let d = 0; d < 30; d++)
    for (const tool of ["notes.karten", "notes.drill", "vibrato.frei", "bends.messen", "timing.pausen", "shell"]) w.shared.practice.log.push({ start: NOW - d * DAY, end: NOW - d * DAY + 600_000, tool });
  const v = w.tools.vibrato as { attempts: unknown[] };
  for (let i = 0; i < 12; i++) v.attempts.push({ ts: NOW - i * DAY, ex: i % 2 ? "wrist_pivot" : "rate_ladder", bpm: 60, pass: i % 3 === 0, issue: null, notes: [{ slot: 0, note: "G3", found: true, values: { rateHz: 5.5, widthCents: 40 }, failed: [] }] });
  const n = w.tools.notes as { cards: Record<string, unknown> };
  n.cards["gtr6-std:pos2name:0:0"] = { attempts: [{ ts: NOW - DAY, ms: 900, correct: true }, { ts: NOW, ms: 2400, correct: false }], total: 2, wrong: 1, firstSeen: NOW - DAY };
  return JSON.parse(serializeWhole(w, tools));
}

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
const JUNK = [null, 0, -1, 1e308, -1e308, Number.MAX_SAFE_INTEGER, 1.5, "", "x", "<img src=x onerror=alert(1)>", "NaN", true, false, [], [1, "a", null], {}, { a: { b: [] } }, "9".repeat(400)];

/** Every [parent, key] in the tree (arrays limited to a few entries, so deep parts get picked too). */
function slots(x: unknown, out: [Record<string, unknown> | unknown[], string | number][] = []) {
  if (Array.isArray(x)) x.slice(0, 3).forEach((v, i) => (out.push([x, i]), slots(v, out)));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) (out.push([x as Record<string, unknown>, k]), slots(v, out));
  return out;
}

function mutate(x: unknown, r: () => number): unknown {
  const copy = structuredClone(x);
  for (let n = 1 + Math.floor(r() * 4); n > 0; n--) {
    const all = slots(copy);
    if (!all.length) break;
    const [parent, key] = all[Math.floor(r() * all.length)];
    const op = r();
    if (op < 0.15 && !Array.isArray(parent)) delete (parent as Record<string, unknown>)[key as string];
    else if (op < 0.25 && Array.isArray(parent)) parent.length = Math.floor(r() * parent.length);
    else (parent as Record<string | number, unknown>)[key] = structuredClone(JUNK[Math.floor(r() * JUNK.length)]);
  }
  return copy;
}

function renders(w: Whole) {
  const ctx = shellCtx(tools, w);
  for (const page of [homePage, practicePage, logPage]) {
    const root = document.createElement("div");
    (page(root, ctx) as (() => void) | void)?.();
  }
  const app = (id: string) => ({ state: w.tools[id], shared: w.shared, save: () => true, practiceView: () => {} });
  for (const [page, id] of [[notesHome, "notes"], [vibratoHome, "vibrato"], [vibratoProgress, "vibrato"]] as const) {
    const root = document.createElement("div");
    (page(root, app(id) as never) as (() => void) | void)?.();
  }
  for (const t of tools) t.summary?.(w.tools[t.id] as never, w.shared);
}

afterEach(() => (document.body.innerHTML = ""));

describe("robustness: broken backups", () => {
  it("the sample itself imports and renders", () => {
    const w = parseImport(JSON.stringify(sample()), tools) as Whole;
    expect("error" in w).toBe(false);
    renders(w);
  });

  it("400 broken variants: no crash and a fixed point after normalising; every fifth renders every page", () => {
    const base = sample(), r = rng(20261202);
    let accepted = 0;
    for (let i = 0; i < 400; i++) {
      const m = mutate(base, r);
      let w: Whole | { error: string };
      try {
        w = parseImport(JSON.stringify(m), tools);
      } catch (e) {
        throw new Error(`variant ${i} crashed the import: ${e}`);
      }
      if ("error" in w) continue;
      accepted++;
      const once = serializeWhole(w, tools);
      const again = normalizeWhole(JSON.parse(once), tools) as Whole;
      expect("error" in again, `variant ${i}`).toBe(false);
      const twice = serializeWhole(again, tools);
      if (twice !== once) {
        let k = 0;
        while (once[k] === twice[k]) k++;
        throw new Error(`variant ${i}: normalising twice changes it at …${once.slice(Math.max(0, k - 120), k + 60)}… → …${twice.slice(Math.max(0, k - 120), k + 60)}…`);
      }
      if (i % 5) continue; // rendering every variant exhausts happy-dom's memory (a real browser stays flat: checked)
      try {
        renders(w);
      } catch (e) {
        throw new Error(`variant ${i} breaks a page: ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`);
      }
    }
    expect(accepted).toBeGreaterThan(100); // most variants are still a backup worth loading
  }, 120_000);
});
