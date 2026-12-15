// Inlay Timing Coach: the Grundbeat as a mirror and reference, then the pause series. Input and calibration belong to the frame.
import "./styles.css";
import type { Tool } from "../../shell/types";
import { EXERCISES, P_IDS } from "./core/plan";
import { type TimingState, timingData } from "./data";
import { homePage, passed } from "./ui/home";
import { setLocale, t, tx } from "./ui/i18n";
import { logoMark } from "./ui/logo";
import { exercisePage, grundPage } from "./ui/round";

export const timingTool: Tool<TimingState> = {
  id: "timing",
  text: () => ({ name: t().toolName, blurb: t().blurb, areas: { grundbeat: t().areas.grundbeat, pausen: t().areas.pausen } }),
  icon: logoMark(18),
  routes: { "": homePage, grundbeat: grundPage, uebung: exercisePage },
  area: (route) => (route === "grundbeat" ? "grundbeat" : route === "uebung" ? "pausen" : "other"),
  data: timingData,
  summary: (st) => {
    const next = P_IDS.find((id) => !passed(st, id));
    return next ? t().summary.next(EXERCISES[next].step, tx(EXERCISES[next].title)) : t().summary.all;
  },
  setLocale: (lang) => setLocale(lang),
};
