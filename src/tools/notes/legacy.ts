// Carries NoteLearner's progress over into Inlay Notes once: its IndexedDB first, else its localStorage save, or an
// exported file. NoteLearner's storage is only read (never IdbStore.migrateFrom or loadState: both write).
import { normalizePractice, normalizeSettings } from "../../shell/whole";
import type { Legacy, LegacyResult } from "../../shell/types";
import { type AppState, normalizeState, STORAGE_KEY } from "./core/store";
import { readNoteLearnerDb } from "./legacy-db";

/** NoteLearner's practice areas; its compact log stores the index into this list. */
const OLD_AREAS = ["karten", "drill", "weak", "other"];
const isObj = (v: unknown): v is Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v);

/** NoteLearner's state → Inlay Notes' part plus the shared parts (settings, practice time under notes.<area>, backup date). */
export function splitAppState(raw: unknown): LegacyResult<AppState> | { error: string } {
  const state = normalizeState(raw);
  if ("error" in state) return state;
  const r = raw as Record<string, any>;
  const log = (Array.isArray(r.practice?.log) ? r.practice.log : []).flatMap((e: any) =>
    Array.isArray(e) ? (OLD_AREAS[e[2]] ? [[e[0], e[1], `notes.${OLD_AREAS[e[2]]}`]] : [])
    : isObj(e) && OLD_AREAS.includes(e.tool) ? [{ start: e.start, end: e.end, tool: `notes.${e.tool}` }] : [],
  );
  return {
    state,
    shared: {
      settings: normalizeSettings(r.settings),
      practice: normalizePractice({ ...(isObj(r.practice) ? r.practice : {}), log }),
      lastExport: typeof r.lastExport === "number" ? r.lastExport : null,
    },
  };
}

export const notelearnerLegacy: Legacy<AppState> = {
  id: "notelearner",
  async read({ idb, ls }) {
    if (idb) {
      try {
        const raw = await readNoteLearnerDb(idb);
        if (raw) return splitAppState(raw);
      } catch {
        // IndexedDB refused (private mode, file:// rules): NoteLearner then kept its data in localStorage
      }
    }
    const text = ls.getItem(STORAGE_KEY);
    if (text === null) return null;
    try {
      return splitAppState(JSON.parse(text));
    } catch {
      return { error: `${STORAGE_KEY} is not JSON` };
    }
  },
  fromExport(json) {
    // NoteLearner's export: its whole state; an Inlay Sessions backup has "shared" and "tools" instead
    if (!isObj(json) || "shared" in json || !("cards" in json)) return null;
    const r = splitAppState(json);
    return "error" in r ? null : r;
  },
};
