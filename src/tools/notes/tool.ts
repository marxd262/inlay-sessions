// Inlay Notes: NoteLearner as a tool of Inlay Sessions.
import "./styles.css";
import type { Tool } from "../../shell/types";
import { buildCards, type Direction } from "./core/cards";
import { INSTRUMENTS } from "../../shared/instrument";
import { setGuitarScale } from "./core/stats";
import { type AppState, getUnlocked } from "./core/store";
import { unlockedCardIds } from "./core/unlock";
import { notesData } from "./data";
import { notelearnerLegacy } from "./legacy";
import { drillPage } from "./ui/drill";
import { homePage } from "./ui/home";
import { setLocale, t } from "./ui/i18n";
import { logoMark } from "./ui/logo";
import { progressPage, progressTimePage } from "./ui/progress";
import { sessionPage } from "./ui/session";

const AREAS = ["karten", "drill", "weak", "check", "auswahl"];
const DIRS: Direction[] = ["pos2name", "name2pos"];

/** "42 of 132 cards unlocked", as the Karten card on the Notes start page says it. */
function unlockSummary(st: AppState): string {
  const inst = INSTRUMENTS.find((i) => i.id === st.settings.instrumentId) ?? INSTRUMENTS[0];
  const total = buildCards(inst).filter((c) => c.dir === "pos2name" || c.dir === "name2pos").length;
  const free = DIRS.reduce((n, d) => n + unlockedCardIds(inst, d, getUnlocked(st, inst)[d]).size, 0);
  return t().home.meta.karten(free, total);
}

export const notesTool: Tool<AppState> = {
  id: "notes",
  text: () => ({ name: t().toolName, blurb: t().home.tagline, areas: t().tracker.tools }),
  icon: logoMark(18),
  routes: {
    "": homePage,
    drill: drillPage,
    karten: sessionPage("learn"),
    weak: sessionPage("weak"),
    check: sessionPage("check"),
    auswahl: sessionPage("free"), // not "frei": that area and its colour are the Vibrato Coach's
    fortschritt: progressPage,
    "fortschritt/zeit": progressTimePage,
  },
  area: (route) => (AREAS.includes(route) ? route : "other"),
  data: notesData,
  summary: unlockSummary,
  setLocale: (lang, naming) => setLocale({ lang, naming }),
  onState: (st) => setGuitarScale(st.settings.targetMs),
  legacy: [notelearnerLegacy],
  // before it was shared, the guitar input lived in Notes' settings
  liftShared: (raw) => {
    const input = (raw as { settings?: { input?: unknown } } | null)?.settings?.input;
    return input && typeof input === "object" ? { input: input as never } : {};
  },
};
