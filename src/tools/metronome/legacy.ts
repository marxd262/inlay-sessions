// The old Metronome (marxd262.github.io/Metronome, same origin as the toolkit online) kept its settings in localStorage
// under guitarMetronomeSettings. Taken over once, only read. Its themes and active tab are the toolkit's now.
import type { Legacy, LegacyResult } from "../../shell/types";
import { deserializeSettings, migrateLegacyPattern, parseSavedSettings, type Pattern } from "./core/logic";
import { defaultState, type MetronomeState, normalizeState } from "./data";

export const OLD_STORAGE_KEY = "guitarMetronomeSettings";

/** The old app's defaults, shaped as it stored them. */
function oldDefaults() {
  const d = defaultState();
  return {
    topBar: { soundStyle: d.sound as string, volume: d.volume, countInBeats: d.countInBeats, patternEditorOpen: d.patternEditorOpen, pattern: d.pattern as Pattern },
    metronome: { ...d.metronome } as Record<string, unknown>,
    ramp: { ...d.ramp } as Record<string, unknown>,
    practice: { ...d.practice } as Record<string, unknown>,
  };
}

/** The old app's save → this tool's state, the way the old app loaded it (section-wise merge, then the pattern). */
export function fromOldSave(text: string): LegacyResult<MetronomeState> | { error: string } {
  const parsed = parseSavedSettings(text);
  if (!parsed) return { error: `${OLD_STORAGE_KEY} is not a saved state` };
  const defaults = oldDefaults();
  const s = deserializeSettings(text, defaults);
  const state = normalizeState({
    sound: s.topBar.soundStyle,
    volume: s.topBar.volume,
    countInBeats: s.topBar.countInBeats,
    patternEditorOpen: s.topBar.patternEditorOpen,
    pattern: migrateLegacyPattern(parsed, defaults),
    metronome: s.metronome,
    ramp: s.ramp,
    practice: s.practice,
  });
  return "error" in state ? state : { state, shared: {} };
}

export const metronomeLegacy: Legacy<MetronomeState> = {
  id: "metronome",
  async read({ ls }) {
    const text = ls.getItem(OLD_STORAGE_KEY);
    return text === null ? null : fromOldSave(text);
  },
  fromExport: () => null, // the old app had no export
};
