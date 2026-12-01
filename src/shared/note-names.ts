// Note names in the three spellings the user can choose; shared by every tool that shows notes.
/** en: C D E F G A B · de: C D E F G A H with B = B♭ · solfege: Do Re Mi Fa Sol La Si */
export type Naming = "en" | "de" | "solfege";
const NAMES: Record<Naming, { sharp: string[]; flat: string[] }> = {
  en: {
    sharp: ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"],
    flat: ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"],
  },
  de: {
    sharp: ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "H"],
    flat: ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B", "H"],
  },
  solfege: {
    sharp: ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"],
    flat: ["Do", "Re♭", "Re", "Mi♭", "Mi", "Fa", "Sol♭", "Sol", "La♭", "La", "Si♭", "Si"],
  },
};

export function noteLabel(pc: number, pref: "sharp" | "flat", naming: Naming = "en"): string {
  return NAMES[naming][pref][pc];
}

let naming: Naming = "en";
/** The spelling the user chose; set with the language (shell and tools switch together). */
export const setNaming = (n: Naming) => void (naming = n);
export const currentNaming = (): Naming => naming;
/** A note name in the chosen spelling. */
export const label = (pc: number, pref: "sharp" | "flat") => noteLabel(pc, pref, naming);
