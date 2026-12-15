// Every user-visible string of the Timing Coach, German and English (the English dictionary is typed against the
// German one, so a missing key fails the type check).
import type { Input } from "../core/plan";

export type Lang = "de" | "en";
type Lean = "rush" | "drag" | "hold";
const deN = (x: number, d = 0) => x.toFixed(d).replace(".", ",");

const de = {
  locale: "de-DE",
  toolName: "Inlay Timing Coach",
  shellName: "Inlay Sessions",
  blurb: "Im Takt bleiben, auch wenn der Klick schweigt",
  areas: { grundbeat: "Grundbeat", pausen: "Pausen" },
  summary: { next: (step: string, title: string) => `Weiter: ${step} ${title}`, all: "Alle Stufen bestanden" },
  inputs: { guitar: "Gitarre", mouse: "Maus", keys: "Tasten" } as Record<Input, string>,
  /** "12 ms früh", "3 ms spät", "0 ms". */
  lage: (ms: number) => `${Math.abs(Math.round(ms))} ms${Math.round(ms) < 0 ? " früh" : Math.round(ms) > 0 ? " spät" : ""}`,
  num: deN,
  home: {
    lede: "Erst der Grundbeat als Spiegel, dann Takte ohne Klick: gemessen wird, was die Pause mit deinem Timing macht.",
    grundText: "Viertel zum Klick, acht Takte. Kein Bestehen, nur wo du liegst.",
    notToday: "Heute noch nicht gemessen",
    series: "Pausen im Klick",
    bars: (click: number, rest: number, times: number) => `${click} ${click === 1 ? "Takt" : "Takte"} Klick · ${rest} ${rest === 1 ? "Takt" : "Takte"} Pause · ×${times}`,
    passedAt: (bpm: number) => `bestanden bei ${bpm} BPM`,
    progress: (k: number, n: number, inARow: boolean) => `${k} von ${n} ${inARow ? "in Folge" : "insgesamt"}`,
  },
  round: {
    tempo: "Tempo",
    input: "Eingabe",
    count: "Zählen",
    inRow: (n: number) => `${n} in Folge`,
    inTotal: (n: number) => `${n} insgesamt`,
    unknown: "Diese Übung gibt es nicht.",
    refToday: (lage: string, sd: number, bpm: number) => `Bezug: <b>${lage} ±${Math.round(sd)} ms</b> · Grundbeat heute bei ${bpm} BPM`,
    refOwn: "Noch kein passender Grundbeat heute: es zählen die Takte mit Klick dieser Runde",
    refLink: "Grundbeat messen",
    inputLine: (name: string) => `Eingabe: ${name}`,
    mic: "Ein Mikrofon hört den Klick mit: bitte mit Kopfhörern spielen.",
    noLatency: "Die Verzögerung ist noch nicht gemessen, die Lage im Grundbeat ist darum ungenau.",
    measureLink: "Jetzt messen",
    idle: { guitar: "Viertel auf einer gedämpften Saite · Leertaste startet", mouse: "Viertel mit einem Mausklick auf die Seite · Leertaste startet", keys: "Viertel mit einer Buchstabentaste · Leertaste startet" } as Record<Input, string>,
    stage: { ready: "Bereit", countIn: "Einzählen", click: "mit Klick", rest: "ohne Klick", mirror: "Dein Spiegel", over: "Runde vorbei", keepGoing: "weiterzählen, weiterspielen" },
    start: "Start",
    stop: "Stopp",
    again: "Nochmal",
    strip: { in: "ein", rest: "stumm" },
    passCount: (k: number, n: number, inARow: boolean) => `${k} von ${n} ${inARow ? "in Folge" : "insgesamt"}`,
    goal: (tol: number) => `Ziel: jeder Wiedereinstieg innerhalb ±${tol} ms um deinen Bezug`,
    grundGoal: "Viertel zum Klick, acht Takte. Kein Bestehen: nur wo du liegst.",
    unvFoot: "* vorläufiger Wert, wird mit deinen eigenen Messungen festgelegt",
  },
  draw: { click: "Klick", ref: "Bezug", late: "↑ spät", early: "↓ früh", earlyWord: "früh", lateWord: "spät", raster: "Anschläge über dem Raster", ruler: "Lage und Streuung" },
  legend: { withClick: "mit Klick", noClick: "ohne Klick", pause: "Pause", band: "dein Bezug ± Streuung", exact: "genau auf dem Klick" },
  grund: {
    lage: ["Lage", "Mittel aller Anschläge"],
    spread: ["Streuung", "wie eng du um deine Lage spielst"],
    strokes: ["Anschläge", "erkannt"],
    ref: ["Bezug", "BPM, gilt heute"],
    verdict: "Das ist dein Bezug für die Pausen-Übungen: dort zählt nur, was davon abweicht.",
    tooFew: (n: number, total: number) => `Zu wenige Anschläge erkannt (${n} von ${total}). Ein Bezug braucht mindestens 24.`,
  },
  p: {
    reentry: "Wiedereinstieg",
    pause: (i: number) => `Pause ${i}`,
    none: "kein Anschlag",
    tempo: "Tempo ohne Klick",
    tempoSub: (bpm: number, lean: Lean) => `BPM statt ${bpm} · du ${lean === "rush" ? "eilst" : lean === "drag" ? "schleppst" : "hältst das Tempo"}`,
    worst: "Größter Wiedereinstieg",
    worstSub: (own: boolean) => `um deinen Bezug${own ? " (aus dieser Runde)" : ""}`,
    strokes: ["Anschläge", "erkannt"],
    passed: (tol: number) => `Bestanden: alle Wiedereinstiege innerhalb ±${tol} ms.`,
    failed: (n: number, m: number, tol: number) => `Noch nicht: ${n} von ${m} Wiedereinstiegen außerhalb ±${tol} ms.`,
  },
};
export type Dict = typeof de;

const en: Dict = {
  locale: "en-GB",
  toolName: "Inlay Timing Coach",
  shellName: "Inlay Sessions",
  blurb: "Stay in time, even when the click goes quiet",
  areas: { grundbeat: "Base beat", pausen: "Pauses" },
  summary: { next: (step, title) => `Next: ${step} ${title}`, all: "All steps passed" },
  inputs: { guitar: "Guitar", mouse: "Mouse", keys: "Keys" },
  lage: (ms) => `${Math.abs(Math.round(ms))} ms${Math.round(ms) < 0 ? " early" : Math.round(ms) > 0 ? " late" : ""}`,
  num: (x, d = 0) => x.toFixed(d),
  home: {
    lede: "First the base beat as a mirror, then bars without the click: what is measured is what the silence does to your timing.",
    grundText: "Quarters to the click, eight bars. No passing, just where you sit.",
    notToday: "Not measured today",
    series: "Pauses in the click",
    bars: (click, rest, times) => `${click} ${click === 1 ? "bar" : "bars"} click · ${rest} ${rest === 1 ? "bar" : "bars"} rest · ×${times}`,
    passedAt: (bpm) => `passed at ${bpm} BPM`,
    progress: (k, n, inARow) => `${k} of ${n} ${inARow ? "in a row" : "in total"}`,
  },
  round: {
    tempo: "Tempo",
    input: "Input",
    count: "Count",
    inRow: (n) => `${n} in a row`,
    inTotal: (n) => `${n} in total`,
    unknown: "This exercise does not exist.",
    refToday: (lage, sd, bpm) => `Reference: <b>${lage} ±${Math.round(sd)} ms</b> · base beat today at ${bpm} BPM`,
    refOwn: "No matching base beat today: this round's click bars count",
    refLink: "Measure the base beat",
    inputLine: (name) => `Input: ${name}`,
    mic: "A microphone hears the click too: please play with headphones.",
    noLatency: "The delay is not measured yet, so where you sit in the base beat is not exact.",
    measureLink: "Measure now",
    idle: { guitar: "Quarters on a muted string · Space starts", mouse: "Quarters with a mouse click on the page · Space starts", keys: "Quarters with a letter key · Space starts" },
    stage: { ready: "Ready", countIn: "Count-in", click: "with click", rest: "without click", mirror: "Your mirror", over: "Round over", keepGoing: "keep counting, keep playing" },
    start: "Start",
    stop: "Stop",
    again: "Again",
    strip: { in: "in", rest: "silent" },
    passCount: (k, n, inARow) => `${k} of ${n} ${inARow ? "in a row" : "in total"}`,
    goal: (tol) => `Goal: every re-entry within ±${tol} ms of your reference`,
    grundGoal: "Quarters to the click, eight bars. No passing: just where you sit.",
    unvFoot: "* provisional value, to be set from your own measurements",
  },
  draw: { click: "Click", ref: "Reference", late: "↑ late", early: "↓ early", earlyWord: "early", lateWord: "late", raster: "Strokes over the grid", ruler: "Where you sit and how tight" },
  legend: { withClick: "with click", noClick: "without click", pause: "Rest", band: "your reference ± spread", exact: "exactly on the click" },
  grund: {
    lage: ["Position", "mean of all strokes"],
    spread: ["Spread", "how tightly you play around it"],
    strokes: ["Strokes", "detected"],
    ref: ["Reference", "BPM, valid today"],
    verdict: "This is your reference for the pause exercises: there only what differs from it counts.",
    tooFew: (n, total) => `Too few strokes detected (${n} of ${total}). A reference needs at least 24.`,
  },
  p: {
    reentry: "Re-entry",
    pause: (i) => `Rest ${i}`,
    none: "no stroke",
    tempo: "Tempo without click",
    tempoSub: (bpm, lean) => `BPM instead of ${bpm} · you ${lean === "rush" ? "rush" : lean === "drag" ? "drag" : "hold the tempo"}`,
    worst: "Largest re-entry",
    worstSub: (own) => `from your reference${own ? " (from this round)" : ""}`,
    strokes: ["Strokes", "detected"],
    passed: (tol) => `Passed: every re-entry within ±${tol} ms.`,
    failed: (n, m, tol) => `Not yet: ${n} of ${m} re-entries outside ±${tol} ms.`,
  },
};

const DICTS: Record<Lang, Dict> = { de, en };
let lang: Lang = "de";

export function setLocale(l: Lang) {
  lang = l;
}
export const t = (): Dict => DICTS[lang];
/** A text of the exercise config in the current language. */
export const tx = (x: { de: string; en: string }) => x[lang];
