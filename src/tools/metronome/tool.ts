// Inlay Metronome: the guitar practice metronome as a tool of Inlay Sessions. Three modes, one rhythm pattern.
import "./styles.css";
import type { Tool } from "../../shell/types";
import { computeEffectiveBpm, computeSlowBpm, presetByName } from "./core/logic";
import { type MetronomeState, metronomeData } from "./data";
import { metronomeLegacy } from "./legacy";
import { type PresetName, setLocale, t } from "./ui/i18n";
import { logoMark, metronomePage } from "./ui/page";

/** After a run "Weiter: Ramp 80 → 140 BPM" (the mode last started, its tempo); before any "120 BPM · ♩ Viertel". */
function summary(st: MetronomeState): string {
  if (st.lastMode) {
    const tempo = st.lastMode === "ramp" ? `${st.ramp.startBpm} → ${st.ramp.stopBpm}`
      : st.lastMode === "practice" ? `${computeSlowBpm(st.practice.baseBpm, st.practice.deltaPercent)} ↔ ${st.practice.baseBpm}`
      : String(computeEffectiveBpm(st.metronome.bpm, st.metronome.percent));
    return t().resume(t().modes[st.lastMode], tempo);
  }
  const p = presetByName(st.pattern.preset);
  return t().summary(st.metronome.bpm, p ? `${p.glyph} ${t().presets[p.name as PresetName]}` : t().pattern.custom);
}

export const metronomeTool: Tool<MetronomeState> = {
  id: "metronome",
  text: () => ({ name: t().toolName, blurb: t().blurb, areas: { metronom: t().modes.metronom, ramp: t().modes.ramp, practice: t().modes.practice } }),
  icon: logoMark(18),
  routes: { "": metronomePage("metronom"), ramp: metronomePage("ramp"), practice: metronomePage("practice") },
  area: (route) => (route === "ramp" ? "ramp" : route === "practice" ? "practice" : "metronom"),
  data: metronomeData,
  summary,
  resume: (st) => (st.lastMode && st.lastMode !== "metronom" ? st.lastMode : ""),
  setLocale: (lang) => setLocale(lang),
  legacy: [metronomeLegacy],
};
