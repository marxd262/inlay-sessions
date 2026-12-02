// Every user-visible string of the metronome, German and English (the English dictionary is typed against the German
// one, so a missing key fails the type check).
import type { Mode, Sound } from "../data";

export type Lang = "de" | "en";

const de = {
  locale: "de-DE",
  toolName: "Inlay Metronome",
  shellName: "Inlay Sessions",
  blurb: "Metronom mit Rhythmus-Raster, Tempo-Rampe und Wechsel langsam/schnell",
  modes: { metronom: "Metronom", ramp: "Ramp", practice: "Practice" } as Record<Mode, string>,
  modesLabel: "Modus",
  sound: "Klang",
  sounds: { click: "Click", beep: "Beep", wood: "Holzblock" } as Record<Sound, string>,
  volume: "Lautstärke",
  countIn: "Einzählen",
  start: "Start",
  stop: "Stopp",
  bpm: "BPM",
  countingIn: "Einzählen",
  audioBlocked: "Der Ton ist nicht gestartet. Drück noch einmal Start – bleibt es still, lade die Seite neu.",
  tap: "Tap",
  tapHint: "Im Takt tippen, um das Tempo zu setzen",
  quickSelect: "Gängige Werte",
  fields: {
    bpm: "BPM",
    percent: "% vom Tempo",
    startBpm: "Start-BPM",
    stopBpm: "Ziel-BPM",
    scaleMode: "Schritt",
    scalePercent: "% pro Schritt",
    scaleFixed: "BPM pro Schritt",
    scaleAmount: "Schrittgröße",
    stepBars: "Schritt alle (Takte)",
    baseBpm: "Schnelles Tempo (BPM)",
    deltaPercent: "Langsamer um %",
    barsPerPhase: "Takte pro Phase",
    breakBeats: "Pause (Schläge)",
  },
  segments: ["Langsam", "Pause", "Schnell", "Pause"],
  rampTo: (bpm: number) => `→ ${bpm} BPM`,
  rampHeld: "Ziel erreicht",
  pattern: {
    title: "Rhythmus",
    preset: "Vorlage",
    custom: "Eigenes Muster",
    beats: "Schläge",
    division: "Unterteilung",
    slots: (n: number) => `${n} Felder`,
    hide: "Ausblenden",
    show: "Einblenden",
    grid: "Rhythmus-Felder",
    levels: ["stumm", "leise", "normal", "betont"],
    slot: (beat: number, slot: number, level: string) => `Schlag ${beat}, Feld ${slot}: ${level}`,
    hint: "Klick: nächste Stufe, Shift-Klick: zurück, Pfeiltasten bewegen",
  },
  presets: {
    quarter: "Viertel", eighths: "Achtel", "offbeat-eighths": "Achtel auf der Off-Beat", triplets: "Triole",
    "triplet-first-two": "Triole, erste zwei", "triplet-outer": "Triole, äußere zwei", "triplet-last-two": "Triole, letzte zwei",
    "triplet-middle": "Triole, nur Mitte", sixteenths: "Sechzehntel", "offbeat-sixteenths": "Sechzehntel auf der Off-Beat",
    gallop: "Galopp", "reverse-gallop": "Galopp umgekehrt", "sixteenth-eighth-sixteenth": "16tel-8tel-16tel",
    "dotted-eighth-sixteenth": "Punktierte Achtel + 16tel", "sixteenth-dotted-eighth": "16tel + punktierte Achtel",
  },
  summary: (bpm: number, rhythm: string) => `${bpm} BPM · ${rhythm}`,
  resume: (mode: string, tempo: string) => `Weiter: ${mode} ${tempo} BPM`,
  /** k draws a keycap. */
  keys: (k: (key: string) => string) => `${k("Leertaste")} Start/Stopp · ${k("↑")} ${k("↓")} Tempo · mit ${k("Shift")} ±5`,
};
export type Dict = typeof de;
/** A preset's name as the texts know it (every preset of PATTERN_PRESETS has one, see i18n.test). */
export type PresetName = keyof Dict["presets"];

const en: Dict = {
  locale: "en-GB",
  toolName: "Inlay Metronome",
  shellName: "Inlay Sessions",
  blurb: "A metronome with a rhythm grid, a tempo ramp and slow/fast practice",
  modes: { metronom: "Metronome", ramp: "Ramp", practice: "Practice" },
  modesLabel: "Mode",
  sound: "Sound",
  sounds: { click: "Click", beep: "Beep", wood: "Wood block" },
  volume: "Volume",
  countIn: "Count-in",
  start: "Start",
  stop: "Stop",
  bpm: "BPM",
  countingIn: "Count-in",
  audioBlocked: "Audio didn’t start. Press Start again – if it stays silent, reload the page.",
  tap: "Tap",
  tapHint: "Tap in time to set the tempo",
  quickSelect: "Common values",
  fields: {
    bpm: "BPM",
    percent: "% of BPM",
    startBpm: "Start BPM",
    stopBpm: "Target BPM",
    scaleMode: "Step",
    scalePercent: "% per step",
    scaleFixed: "BPM per step",
    scaleAmount: "Step size",
    stepBars: "Step every (bars)",
    baseBpm: "Fast tempo (BPM)",
    deltaPercent: "Slower by %",
    barsPerPhase: "Bars per phase",
    breakBeats: "Break (beats)",
  },
  segments: ["Slow", "Break", "Fast", "Break"],
  rampTo: (bpm) => `→ ${bpm} BPM`,
  rampHeld: "Target reached",
  pattern: {
    title: "Rhythm",
    preset: "Preset",
    custom: "Custom pattern",
    beats: "Beats",
    division: "Division",
    slots: (n) => `${n} slots`,
    hide: "Hide",
    show: "Show",
    grid: "Rhythm slots",
    levels: ["muted", "quiet", "normal", "accented"],
    slot: (beat, slot, level) => `Beat ${beat}, slot ${slot}: ${level}`,
    hint: "Click: next level, shift-click: back, arrow keys move",
  },
  presets: {
    quarter: "Quarter", eighths: "Eighths", "offbeat-eighths": "Offbeat eighths", triplets: "Triplet",
    "triplet-first-two": "Triplet, first two", "triplet-outer": "Triplet, outer two", "triplet-last-two": "Triplet, last two",
    "triplet-middle": "Triplet, middle only", sixteenths: "Sixteenths", "offbeat-sixteenths": "Sixteenth offbeats",
    gallop: "Gallop", "reverse-gallop": "Reverse gallop", "sixteenth-eighth-sixteenth": "16th-8th-16th",
    "dotted-eighth-sixteenth": "Dotted eighth + 16th", "sixteenth-dotted-eighth": "16th + dotted eighth",
  },
  summary: (bpm, rhythm) => `${bpm} BPM · ${rhythm}`,
  resume: (mode, tempo) => `Next: ${mode} ${tempo} BPM`,
  keys: (k) => `${k("Space")} start/stop · ${k("↑")} ${k("↓")} tempo · with ${k("Shift")} ±5`,
};

const DICTS: Record<Lang, Dict> = { de, en };
let lang: Lang = "de";
export function setLocale(l: Lang) {
  lang = l;
}
export const t = (): Dict => DICTS[lang];
