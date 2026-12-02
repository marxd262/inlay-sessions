// Inlay Vibrato Coach: the Vibrato Coach as a tool of Inlay Sessions. Input and calibration belong to the frame.
import "./styles.css";
import type { Tool } from "../../shell/types";
import { type VibratoState, vibratoData } from "./data";
import { EXERCISES } from "./exercises/config";
import { passCount } from "./exercises/grade";
import { exercisePage, exercisesPage, ORDER } from "./ui/exercises";
import { freePage } from "./ui/free";
import { homePage } from "./ui/home";
import { setLocale, t, tx } from "./ui/i18n";
import { logoMark } from "./ui/logo";
import { progressPage, progressTimePage } from "./ui/progress";

/** "Weiter: 2.1 Handgelenk" for the first exercise not yet passed, else "Alle Übungen bestanden". */
function summary(st: VibratoState): string {
  const next = ORDER.find((id) => {
    const ex = EXERCISES[id];
    return passCount(st.attempts.filter((a) => a.ex === id), st.settings.inARow[id] ?? ex.passRule.inARow) < ex.passRule.count;
  });
  return next ? t().summary.next(EXERCISES[next].step, tx(EXERCISES[next].title)) : t().summary.all;
}

export const vibratoTool: Tool<VibratoState> = {
  id: "vibrato",
  text: () => ({ name: t().toolName, blurb: t().home.tagline, areas: { uebungen: t().tracker.tools.uebungen, frei: t().tracker.tools.frei } }),
  icon: logoMark(18),
  routes: {
    "": homePage,
    uebungen: exercisesPage,
    uebung: exercisePage,
    frei: freePage,
    fortschritt: progressPage,
    "fortschritt/zeit": progressTimePage,
  },
  area: (route) => (route === "uebungen" || route === "uebung" ? "uebungen" : route === "frei" ? "frei" : "other"),
  data: vibratoData,
  summary,
  setLocale: (lang) => setLocale(lang),
};
