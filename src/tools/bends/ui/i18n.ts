// Every user-visible string of the Bend Coach, German and English (the English dictionary is typed against the
// German one, so a missing key fails the type check).
export type Lang = "de" | "en";

/** "½ Ton", "1 Ton", "1½ Töne" … for n semitones. */
const tones = (n: number, one: string, many: string) => `${n === 1 ? "½" : `${Math.floor(n / 2)}${n % 2 ? "½" : ""}`} ${n === 1 || n === 2 ? one : many}`;

const de = {
  locale: "de-DE",
  toolName: "Inlay Bend Coach",
  shellName: "Inlay Sessions",
  blurb: "Bends messen: Ziel, erreichte Höhe, Halten und Landung",
  area: "Messen",
  target: "Ziel",
  tones: (n: number) => tones(n, "Ton", "Töne"),
  hint: "Anschlagen, hochziehen, halten, zurücklassen. Gemessen wird gegen den Ton der ersten 100 ms.",
  cols: ["Ausgangston", "Ziel", "Erreicht", "Bend", "Überschießen", "Halten", "Zurück", "Landung"],
  tooLong: "zu lang",
  empty: "Noch keine Bends in dieser Sitzung.",
  notReached: (peak: string) => `nicht erreicht · höchster Punkt ${peak} c`,
  vibrato: "Vibrato",
  yes: "ja",
  no: "nein",
  legend: { start: "Ausgangston", target: "Ziel ±15 c" },
  summary: (target: string) => `Ziel ${target}`,
};
export type Dict = typeof de;

const en: Dict = {
  locale: "en-GB",
  toolName: "Inlay Bend Coach",
  shellName: "Inlay Sessions",
  blurb: "Measure bends: target, height reached, hold and landing",
  area: "Measure",
  target: "Target",
  tones: (n) => tones(n, "tone", "tones"),
  hint: "Pick, bend up, hold, release. Measured against the pitch of the first 100 ms.",
  cols: ["Start note", "Target", "Reached", "Bend", "Overshoot", "Hold", "Released", "Landing"],
  tooLong: "too long",
  empty: "No bends yet in this session.",
  notReached: (peak) => `not reached · highest point ${peak} c`,
  vibrato: "Vibrato",
  yes: "yes",
  no: "no",
  legend: { start: "Start note", target: "Target ±15 c" },
  summary: (target) => `Target ${target}`,
};

const DICTS: Record<Lang, Dict> = { de, en };
let lang: Lang = "de";
export function setLocale(l: Lang) {
  lang = l;
}
export const t = (): Dict => DICTS[lang];
