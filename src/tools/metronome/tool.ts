// Inlay Metronome: the guitar practice metronome as a tool of Inlay Sessions. Three modes, one rhythm pattern.
import "./styles.css";
import type { Tool } from "../../shell/types";
import { presetByName } from "./core/logic";
import { type MetronomeState, metronomeData } from "./data";
import { metronomeLegacy } from "./legacy";
import { setLocale, t } from "./ui/i18n";
import { logoMark, metronomePage } from "./ui/page";

/** "120 BPM · ♩ Viertel": the tempo and the rhythm the metronome mode would play. */
function summary(st: MetronomeState): string {
  const p = presetByName(st.pattern.preset);
  return t().summary(st.metronome.bpm, p ? `${p.glyph} ${t().presets[p.name]}` : t().pattern.custom);
}

export const metronomeTool: Tool<MetronomeState> = {
  id: "metronome",
  text: () => ({ name: t().toolName, blurb: t().blurb, areas: { metronom: t().modes.metronom, ramp: t().modes.ramp, practice: t().modes.practice } }),
  icon: logoMark(18),
  routes: { "": metronomePage("metronom"), ramp: metronomePage("ramp"), practice: metronomePage("practice") },
  area: (route) => (route === "ramp" ? "ramp" : route === "practice" ? "practice" : "metronom"),
  data: metronomeData,
  summary,
  setLocale: (lang) => setLocale(lang),
  legacy: [metronomeLegacy],
};
