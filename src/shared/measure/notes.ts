// Note names (English: B, as in most guitar resources; sharps only) and standard tuning (spec). String 1 = high e … string 6 = low E.
export const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const OPEN_MIDI: Record<number, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
export const STRING_NAMES: Record<number, string> = { 1: "e", 2: "B", 3: "G", 4: "D", 5: "A", 6: "E" };

export const midiToHz = (m: number, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
export const hzToMidi = (hz: number, a4 = 440) => 69 + 12 * Math.log2(hz / a4);
export const centsOf = (hz: number, refHz: number) => 1200 * Math.log2(hz / refHz);
export const noteName = (midi: number) => {
  const m = Math.round(midi);
  return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
};
export const stringFretMidi = (string: number, fret: number) => OPEN_MIDI[string] + fret;

/** "A4", "D#4", "Eb3" → MIDI number, or null. */
export function parseNote(name: string): number | null {
  const m = /^([A-Ha-h])([#♯b♭]?)(-?\d)$/.exec(name.trim());
  if (!m) return null;
  const base = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 } as Record<string, number>)[m[1].toUpperCase()];
  const acc = m[2] === "#" || m[2] === "♯" ? 1 : m[2] === "b" || m[2] === "♭" ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + acc;
}
