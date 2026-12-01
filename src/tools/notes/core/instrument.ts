export type Instrument = { id: string; name: string; strings: number[]; frets: number };

/** strings: MIDI numbers of the open strings, low → high. */
export const GUITAR_6_STD: Instrument = {
  id: "gtr6-std",
  name: "Gitarre 6 (E-Standard)",
  strings: [40, 45, 50, 55, 59, 64],
  frets: 12,
};

export const INSTRUMENTS: Instrument[] = [GUITAR_6_STD];

export const NATURAL_PCS = [0, 2, 4, 5, 7, 9, 11];

export { type Naming, noteLabel } from "../../../shared/note-names";

export function pitchClass(inst: Instrument, string: number, fret: number): number {
  return (inst.strings[string] + fret) % 12;
}

export function isNatural(pc: number): boolean {
  return NATURAL_PCS.includes(pc);
}


/** Display number: 1 = highest string. */
export function stringNumber(inst: Instrument, string: number): number {
  return inst.strings.length - string;
}
