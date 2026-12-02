import { afterEach, describe, expect, it } from "vitest";
import { PATTERN_PRESETS } from "../core/logic";
import { type PresetName, setLocale, t } from "./i18n";

afterEach(() => setLocale("de"));

// modes and sounds are typed against their unions, so tsc catches a missing text; preset names are plain strings in
// the logic, so this test is the check that every preset has a name in both languages
describe("the metronome's texts", () => {
  it.each(["de", "en"] as const)("%s: every preset has a name", (lang) => {
    setLocale(lang);
    expect(PATTERN_PRESETS.filter((p) => !t().presets[p.name as PresetName])).toEqual([]);
  });
});
