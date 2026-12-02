/**
 * The exercises. Edit targets here (README › "Changing exercise targets").
 * No course text was available, so every target is the author's starting default from the spec table:
 * source "UNVERIFIED" unless derived. Values marked [A] in the spec are assumptions; they are listed in each
 * exercise's `assumptions` and in the README.
 */
import type { Exercise, Targets } from "./grade";

const U = "UNVERIFIED";
const A = "UNVERIFIED [A]";

/** wrist_pivot's targets; "as wrist_pivot" in the table. */
const WRIST: Targets = {
  centerTolCents: { value: 10, source: "derived: the trough tolerance (±10 c), so centerMode and the trough target agree" },
  centerMode: { value: "above", source: U },
  troughCents: { min: -10, max: 10, source: U },
  widthCents: { min: 30, max: 70, source: U },
  periodCV: { max: 0.2, source: U },
  widthCV: { max: 0.25, source: U },
};
/** bend_top's targets; "as bend_top" in the table. */
const BEND: Targets = {
  centerTolCents: { value: 15, source: "derived: the peak tolerance (±15 c), so centerMode and the peak target agree" },
  reachMs: { max: 300, source: U },
  overshootCents: { max: 15, source: U },
  centerMode: { value: "below", source: U },
  peakCents: { min: -15, max: 15, source: U },
  troughCents: { min: -50, max: -20, source: U },
};
const PASS = { count: 3, inARow: true, source: "derived: RiffQuest goal mode, three clean runs per milestone (spec)" };
const B10 = { string: 2, fret: 10 }; // A4

export const EXERCISES: Record<string, Exercise> = {
  wrist_pivot: {
    step: "1.2", title: { de: "Handgelenk-Drehung, gestützter Ringfinger", en: "Wrist pivot, supported ring finger" },
    instructions: { de: "B-Saite, 10. Bund (A4) mit dem Ringfinger, Mittel- und Zeigefinger stützen dahinter. Ein Ton pro Takt, 4 Takte. Die Bewegung kommt aus der Drehung des Handgelenks, nicht aus den Fingern. Achte auf gleichmäßige Breite und darauf, dass die Täler auf dem gegriffenen Ton bleiben.", en: "B string, fret 10 (A4) with the ring finger, middle and index finger supporting behind it. One note per bar, 4 bars. The movement comes from rotating the wrist, not from the fingers. Watch for an even width and for the troughs staying on the fretted note." },
    bpm: { default: 60, min: 50, max: 70, source: U },
    segments: [{ items: [{ ...B10, beats: 4, repeat: 4 }] }],
    targets: WRIST,
    passRule: PASS,
  },
  straight_vs_shake: {
    step: "1.3", title: { de: "Gerader Ton, dann Vibrato", en: "Straight note, then vibrato" },
    instructions: { de: "B-Saite, 10. Bund (A4), ein durchgehender Ton: einen Takt ganz ruhig, im nächsten Takt Vibrato. Zweimal. Die Täler sollen dort liegen, wo dein gerader Ton lag.", en: "B string, fret 10 (A4), one continuous note: one bar dead still, the next bar with vibrato. Twice. The troughs should sit where your straight note was." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "je ein Takt gerade und ein Takt Vibrato", en: "one bar straight and one bar vibrato" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ ...B10, beats: 8, split: 4, repeat: 2, targets: {
      straightStdCents: { max: 5, source: U },
      straightMeanCents: { min: -10, max: 10, source: U },
      troughCents: { min: -10, max: 10, source: U },
      peakCents: { min: 30, max: 70, source: U },
    } }] }],
    targets: { centerTolCents: { value: 10, source: "derived: the trough tolerance (±10 c)" } },
    passRule: PASS,
  },
  stop_on_rest: {
    step: "2.4", title: { de: "Genau auf der Pause aufhören", en: "Stop exactly on the rest" },
    instructions: { de: "B-Saite, 10. Bund (A4): ein ganzer Takt mit Vibrato, dann ein Takt Pause, viermal. Der Ton endet genau mit der Pause, ohne dass die Tonhöhe am Ende wegrutscht.", en: "B string, fret 10 (A4): a whole bar with vibrato, then a bar of rest, four times. The note ends exactly with the rest, without the pitch sliding away at the end." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "stopMs ≤ 120 ms als Betrag gelesen: auch zu frühes Aufhören zählt als Abweichung", en: "stopMs ≤ 120 ms read as an absolute value: stopping too early counts as a miss too" }],
    bpm: { default: 55, min: 40, max: 80, source: U },
    segments: [{ repeat: 4, items: [{ ...B10, beats: 4 }, { beats: 4, rest: true }] }],
    targets: { ...WRIST, stopMs: { min: -120, max: 120, source: A }, endSlide: { value: false, source: "spec" } },
    passRule: PASS,
  },
  rate_ladder: {
    step: "2.1", title: { de: "Tempoleiter", en: "Rate ladder" },
    instructions: { de: "B-Saite, 10. Bund (A4), ein gehaltener Ton pro Takt: Takt 1 in Achteln (2 Pulse pro Schlag), Takt 2 in Triolen (3), Takt 3 in Sechzehnteln (4). Ein Puls ist hier eine ganze Schwingung (hoch und wieder zurück).", en: "B string, fret 10 (A4), one held note per bar: bar 1 in eighths (2 pulses per beat), bar 2 in triplets (3), bar 3 in sixteenths (4). A pulse here is a full cycle (up and back down)." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "Puls = ganze Schwingung (offene Frage an den Kurs)", en: "pulse = full cycle (open question for the course)" }],
    bpm: { default: 70, min: 50, max: 90, source: U },
    segments: [{ items: [
      { ...B10, beats: 4, label: { de: "Achtel", en: "eighths" }, targets: { pulsesPerBeat: { target: 2, tolPct: 12, source: U } } },
      { ...B10, beats: 4, label: { de: "Triolen", en: "triplets" }, targets: { pulsesPerBeat: { target: 3, tolPct: 12, source: U } } },
      { ...B10, beats: 4, label: { de: "Sechzehntel", en: "sixteenths" }, targets: { pulsesPerBeat: { target: 4, tolPct: 12, source: U } } },
    ] }],
    targets: { centerTolCents: WRIST.centerTolCents, widthCents: { min: 30, max: 70, source: U }, periodCV: { max: 0.2, source: U } },
    passRule: PASS,
  },
  three_widths: {
    step: "2.2", title: { de: "Drei Breiten", en: "Three widths" },
    instructions: { de: "B-Saite, 10. Bund (A4), drei gehaltene Töne, je ein Takt, im selben Tempo: schmal, mittel, breit. Nur die Breite ändert sich, nicht die Geschwindigkeit.", en: "B string, fret 10 (A4), three held notes, one bar each, at the same rate: narrow, medium, wide. Only the width changes, not the speed." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "je ein Takt pro Breite", en: "one bar per width" }],
    bpm: { default: 70, min: 70, max: 70, source: U },
    segments: [{ items: [
      { ...B10, beats: 4, label: { de: "schmal", en: "narrow" }, targets: { widthCents: { min: 15, max: 35, source: U } } },
      { ...B10, beats: 4, label: { de: "mittel", en: "medium" }, targets: { widthCents: { min: 40, max: 70, source: U } } },
      { ...B10, beats: 4, label: { de: "breit", en: "wide" }, targets: { widthCents: { min: 80, max: 130, source: U } } },
    ] }],
    targets: { centerTolCents: WRIST.centerTolCents },
    groupTargets: [{ kind: "rateNearMedian", pct: 10, source: U }],
    passRule: PASS,
  },
  delayed_onset: {
    step: "2.3", title: { de: "Verzögertes Vibrato", en: "Delayed vibrato" },
    instructions: { de: "B-Saite, 10. Bund (A4), ganze Note: erst gerade, dann Vibrato ab dem nächsten Schlag. Runde 1: ein Schlag gerade, Vibrato ab Schlag 2. Runde 2: zwei Schläge gerade, Vibrato ab Schlag 3.", en: "B string, fret 10 (A4), whole note: straight first, then vibrato from the next beat. Round 1: one beat straight, vibrato from beat 2. Round 2: two beats straight, vibrato from beat 3." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "beide Runden direkt nacheinander in einem Durchgang", en: "both rounds back to back in one run" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [
      { ...B10, beats: 4, onsetBeat: 1, label: { de: "Runde 1", en: "round 1" } },
      { ...B10, beats: 4, onsetBeat: 2, label: { de: "Runde 2", en: "round 2" } },
    ] }],
    targets: {
      centerTolCents: WRIST.centerTolCents,
      straightStdCents: { max: 5, source: U },
      onsetBeats: { tolBeats: 0.125, source: U },
    },
    passRule: PASS,
  },
  wound_strings: {
    step: "3.4", title: { de: "Umsponnene Saiten, nach unten ziehen", en: "Wound strings, pulling down" },
    instructions: { de: "D-Saite 7. Bund (A3), A-Saite 7. Bund (E3), tiefe E-Saite 5. Bund (A2), je ein Takt. Zieh die Saite Richtung Boden. Hinweis: Die Zugrichtung kann das Tool nicht erkennen, denn beide Richtungen machen den Ton höher.", en: "D string fret 7 (A3), A string fret 7 (E3), low E string fret 5 (A2), one bar each. Pull the string towards the floor. Note: the tool cannot detect the pull direction, because both directions raise the pitch." },
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ string: 4, fret: 7, beats: 4 }, { string: 5, fret: 7, beats: 4 }, { string: 6, fret: 5, beats: 4 }] }],
    targets: WRIST,
    passRule: PASS,
  },
  low_frets: {
    step: "3.2", title: { de: "Bünde 1–5", en: "Frets 1–5" },
    instructions: { de: "G-Saite 2. Bund (A3), dann B-Saite 3. Bund (D4), je zwei Takte. Tiefe Bünde brauchen mehr Kraft für dieselbe Breite.", en: "G string fret 2 (A3), then B string fret 3 (D4), two bars each. Low frets need more force for the same width." },
    assumptions: [{ de: "zwei Takte pro Ton", en: "two bars per note" }],
    bpm: { default: 55, min: 55, max: 55, source: U },
    segments: [{ items: [{ string: 3, fret: 2, beats: 8 }, { string: 2, fret: 3, beats: 8 }] }],
    targets: WRIST,
    passRule: PASS,
  },
  high_frets: {
    step: "3.3", title: { de: "Bünde 12–17", en: "Frets 12–17" },
    instructions: { de: "G-Saite 14. Bund (A4), dann B-Saite 15. Bund (D5), je zwei Takte. Hohe Bünde reagieren stark: kleine Bewegung, gleiche Breite.", en: "G string fret 14 (A4), then B string fret 15 (D5), two bars each. High frets react strongly: small movement, same width." },
    assumptions: [{ de: "zwei Takte pro Ton", en: "two bars per note" }],
    bpm: { default: 55, min: 55, max: 55, source: U },
    segments: [{ items: [{ string: 3, fret: 14, beats: 8 }, { string: 2, fret: 15, beats: 8 }] }],
    targets: WRIST,
    passRule: PASS,
  },
  bend_top: {
    step: "4.1", title: { de: "Oben auf dem Bending", en: "Top of the bend" },
    instructions: { de: "G-Saite 7. Bund, Ganzton-Bending (D4 → E4), oben zwei Schläge mit Vibrato halten. Das Vibrato geht vom Zielton nach unten und kommt immer wieder genau auf ihn zurück.", en: "G string fret 7, whole-step bend (D4 → E4), hold on top with vibrato for two beats. The vibrato goes down from the target note and always comes back exactly onto it." },
    assumptions: [{ de: "ein Takt pro Bending", en: "one bar per bend" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ string: 3, fret: 7, bend: 200, beats: 4 }] }],
    targets: BEND,
    passRule: PASS,
  },
  bend_half_high: {
    step: "4.2", title: { de: "Halbton- und hohe Bendings", en: "Half-step and high-fret bends" },
    instructions: { de: "G-Saite 7. Bund Halbton-Bending (D4 → D♯4), dann B-Saite 15. Bund Ganzton-Bending (D5 → E5), jeweils oben mit Vibrato halten.", en: "G string fret 7 half-step bend (D4 → D♯4), then B string fret 15 whole-step bend (D5 → E5), each held on top with vibrato." },
    assumptions: [{ de: "ein Takt pro Bending", en: "one bar per bend" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ string: 3, fret: 7, bend: 100, beats: 4 }, { string: 2, fret: 15, bend: 200, beats: 4 }] }],
    targets: BEND,
    passRule: PASS,
  },
  bend_release: {
    step: "4.3", title: { de: "Bending, Vibrato, zurück", en: "Bend, shake, release" },
    instructions: { de: "G-Saite 7. Bund, Ganzton-Bending mit Vibrato für zwei Schläge, auf Schlag 3 zurück auf den gegriffenen Ton (D4) und dort sauber landen.", en: "G string fret 7, whole-step bend with vibrato for two beats, release to the fretted note (D4) on beat 3 and land cleanly there." },
    assumptions: [{ de: "G-Saite 7. Bund", en: "G string fret 7" }, { de: "ein Takt pro Durchgang", en: "one bar per run" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ string: 3, fret: 7, bend: 200, releaseBeat: 2, beats: 4 }] }],
    targets: { ...BEND, landingCents: { min: -15, max: 15, source: U }, landingBeatMs: { min: -60, max: 60, source: U } },
    passRule: PASS,
  },
  axial: {
    step: "5.1 / 6.4", title: { de: "Axiales Vibrato", en: "Axial vibrato" },
    instructions: { de: "B-Saite 8. Bund (G4), cleaner Sound, ein Ton pro Takt, 4 Takte. Den Finger längs der Saite rollen, nicht ziehen: der Ton schwingt um den gegriffenen Ton herum.", en: "B string fret 8 (G4), clean tone, one note per bar, 4 bars. Roll the finger along the string, don't pull: the pitch swings around the fretted note." },
    assumptions: [{ de: "4 Takte", en: "4 bars" }, { de: "axial = um den Ton zentriert (offene Frage an den Kurs)", en: "axial = centred on the note (open question for the course)" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ string: 2, fret: 8, beats: 4, repeat: 4 }] }],
    targets: {
      centerTolCents: { value: 5, source: "derived: the centre tolerance (±5 c)" },
      centerMode: { value: "around", source: U },
      centerCents: { min: -5, max: 5, source: U },
      widthCents: { min: 10, max: 30, source: U },
      periodCV: { max: 0.2, source: U },
    },
    passRule: PASS,
  },
  butterfly: {
    step: "5.2", title: { de: "Butterfly-Vibrato", en: "Butterfly vibrato" },
    instructions: { de: "B-Saite 10. Bund (A4), nur mit dem Zeigefinger, ein Ton pro Takt, 4 Takte. Die Hand ist vom Hals gelöst, das Handgelenk dreht.", en: "B string fret 10 (A4), index finger only, one note per bar, 4 bars. The hand is off the neck, the wrist rotates." },
    assumptions: [{ de: "4 Takte", en: "4 bars" }],
    bpm: { default: 70, min: 70, max: 70, source: U },
    segments: [{ items: [{ ...B10, beats: 4, repeat: 4 }] }],
    targets: {
      centerTolCents: { value: 10, source: "derived: the free-play tolerance (no trough target in the table)" },
      centerMode: { value: "above", source: U },
      widthCents: { min: 30, max: 80, source: U },
      rateHz: { min: 4.5, max: 7, source: U },
    },
    passRule: PASS,
  },
  forearm: {
    step: "5.3", title: { de: "Unterarm-Vibrato (optional)", en: "Forearm vibrato (optional)" },
    instructions: { de: "B-Saite 10. Bund (A4), ein Ton pro Takt, 4 Takte. Langsam und breit aus dem Unterarm.", en: "B string fret 10 (A4), one note per bar, 4 bars. Slow and wide from the forearm." },
    assumptions: [{ de: "4 Takte", en: "4 bars" }],
    bpm: { default: 60, min: 60, max: 60, source: U },
    segments: [{ items: [{ ...B10, beats: 4, repeat: 4 }] }],
    targets: {
      centerTolCents: { value: 10, source: "derived: the free-play tolerance (no trough target in the table)" },
      centerMode: { value: "above", source: U },
      widthCents: { min: 40, max: 100, source: U },
      rateHz: { min: 2.5, max: 4, source: U },
      periodCV: { max: 0.15, source: U },
    },
    passRule: PASS,
  },
  tempo_width: {
    step: "6.3", title: { de: "Schnelleres Tempo, breiteres Vibrato", en: "Faster tempo, wider vibrato" },
    instructions: { de: "B-Saite 10. Bund (A4), ein gehaltener Ton pro Takt, zwei Takte bei 60, dann 90, dann 120 BPM, mit einem Einzähltakt vor jedem Tempo. Mit dem Tempo wird das Vibrato schneller, und bei 120 mindestens so breit wie bei 60.", en: "B string fret 10 (A4), one held note per bar, two bars at 60, then 90, then 120 BPM, with a count-in bar before each tempo. With the tempo the vibrato gets faster, and at 120 at least as wide as at 60." },
    assumptions: [{ de: "Ton B-Saite 10. Bund (A4)", en: "Note B string fret 10 (A4)" }, { de: "zwei Takte pro Tempo", en: "two bars per tempo" }, { de: "ein Einzähltakt vor jedem Tempo", en: "a count-in bar before each tempo" }, { de: "Rate steigt von Tempo zu Tempo", en: "rate rises from tempo to tempo" }],
    bpm: { default: 60, min: 60, max: 60, source: "spec (per segment: 60, 90, 120)" },
    segments: [
      { bpm: 60, items: [{ ...B10, beats: 4, repeat: 2 }] },
      { bpm: 90, countIn: true, items: [{ ...B10, beats: 4, repeat: 2 }] },
      { bpm: 120, countIn: true, items: [{ ...B10, beats: 4, repeat: 2 }] },
    ],
    targets: { centerTolCents: WRIST.centerTolCents },
    groupTargets: [{ kind: "rateRisesWithTempo", source: A }, { kind: "widthNotSmallerAtFastest", source: U }],
    passRule: PASS,
  },
};
