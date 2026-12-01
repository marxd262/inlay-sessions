// The shell's texts. Tools keep their own dictionaries; setLocale switches all of them together.
import type { Lang, Naming, Tool } from "./types";

const de = {
  locale: "de-DE",
  // a brand name and claim, the same in every language for now (decided 2026-12-01)
  name: "Inlay Sessions",
  claim: "guitar practice that measures, not judges.",
  saveError: "Speichern fehlgeschlagen – der Browser-Speicher ist voll. Neue Antworten gehen beim Neuladen verloren. Exportiere jetzt deinen Fortschritt als Backup.",
  takenOver: "Stand aus einem anderen Tab übernommen",
  loading: "Lädt …",
  tracker: {
    auto: "Auto",
    autoTitle: "Übungszeit automatisch erfassen",
    today: "Heute",
    todayShort: "heute",
    stopwatch: "Stoppuhr",
    timer: "Timer",
    startPause: "Start / Pause",
    reset: "Zurücksetzen",
    collapse: "Einklappen",
    expand: "Ausgeklappt lassen",
    title: "Übungszeit",
  },
};
export type Dict = typeof de;

const en: Dict = {
  locale: "en-US",
  name: "Inlay Sessions",
  claim: "guitar practice that measures, not judges.",
  saveError: "Saving failed – browser storage is full. New answers will be lost on reload. Export your progress as a backup now.",
  takenOver: "Progress taken over from another tab",
  loading: "Loading …",
  tracker: {
    auto: "Auto",
    autoTitle: "Track practice time automatically",
    today: "Today",
    todayShort: "today",
    stopwatch: "Stopwatch",
    timer: "Timer",
    startPause: "Start / pause",
    reset: "Reset",
    collapse: "Collapse",
    expand: "Keep open",
    title: "Practice time",
  },
};

const DICTS: Record<Lang, Dict> = { de, en };
let lang: Lang = "de";

/** On start and whenever the user switches language or note names; tools switch with the shell. */
export function setLocale(l: Lang, naming: Naming, tools: Tool[] = []) {
  lang = l;
  for (const tool of tools) tool.setLocale?.(l, naming);
  if (typeof document !== "undefined") document.documentElement.lang = l;
}

export const t = (): Dict => DICTS[lang];
export const LANG_NAMES: Record<Lang, string> = { de: "Deutsch", en: "English" };
export const NAMING_NAMES: Record<Naming, string> = { en: "C D E F G A B", de: "C D E F G A H", solfege: "Do Re Mi" };
