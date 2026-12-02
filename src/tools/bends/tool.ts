// Inlay Bend Coach: one measuring page for bends, on the shared measuring layer. No exercises, no history.
import type { Tool } from "../../shell/types";
import { type BendsState, bendsData } from "./data";
import { setLocale, t } from "./ui/i18n";
import { measurePage } from "./ui/measure";

/** The mark: a note bent up to its target line. */
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h5c4 0 7-4 7-10V6"/><path d="M11.5 9.5L15 6l3.5 3.5"/><path d="M3 5h18" stroke-width="1.5" opacity=".55"/></svg>`;
const logoMark = (size: number) => MARK.replace("<svg ", `<svg width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false" `);

export const bendsTool: Tool<BendsState> = {
  id: "bends",
  text: () => ({ name: t().toolName, blurb: t().blurb, areas: { messen: t().area } }),
  icon: logoMark(18),
  routes: { "": measurePage },
  area: (route) => (route === "" ? "messen" : "other"),
  data: bendsData,
  summary: (st) => t().summary(t().tones(st.targetCents / 100)),
  setLocale: (lang) => setLocale(lang),
};
