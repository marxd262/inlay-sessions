// The Timing Coach's exercises: the Grundbeat and the pause series, as bars, and a round as beats on one clock (ms).
export type ExId = "grund" | "p1" | "p2" | "p3" | "p4" | "p5";
export type Input = "guitar" | "mouse" | "keys";
export type Exercise = { id: ExId; step: string; title: { de: string; en: string }; click: number; rest: number; times: number };

const p = (id: ExId, step: string, click: number, rest: number, times: number, de: string, en: string): Exercise => ({ id, step, title: { de, en }, click, rest, times });
export const EXERCISES: Record<ExId, Exercise> = {
  grund: p("grund", "", 8, 0, 1, "Grundbeat", "Base beat"),
  p1: p("p1", "P1", 2, 1, 4, "Zwei Takte Klick, ein Takt Pause", "Two bars of click, one bar of rest"),
  p2: p("p2", "P2", 2, 2, 4, "Zwei Takte Klick, zwei Takte Pause", "Two bars of click, two bars of rest"),
  p3: p("p3", "P3", 2, 4, 3, "Zwei Takte Klick, vier Takte Pause", "Two bars of click, four bars of rest"),
  p4: p("p4", "P4", 2, 8, 2, "Zwei Takte Klick, acht Takte Pause", "Two bars of click, eight bars of rest"),
  p5: p("p5", "P5", 1, 16, 1, "Ein Takt Klick, sechzehn Takte Pause", "One bar of click, sixteen bars of rest"),
};
export const P_IDS: ExId[] = ["p1", "p2", "p3", "p4", "p5"];
export const TOL_MS = { value: 30, source: "UNVERIFIED: prototype value, to be set with the user's own guitar data" };
export const BPM = { min: 40, max: 160, default: 80 };
export const clampBpm = (v: number) => (Number.isFinite(v) ? Math.min(BPM.max, Math.max(BPM.min, Math.round(v))) : BPM.default);

export type Beat = { i: number; bar: number; k: number; click: boolean; t: number };
export type Plan = { beats: Beat[]; countIn: Beat[]; spb: number; bars: ("in" | "click" | "rest")[] };

/** One count-in bar, then (click bars, rest bars) × times, then the click bars again so the last pause has a re-entry. */
export function planOf(ex: Exercise, bpm: number, t0: number): Plan {
  const spb = 60000 / bpm;
  const body: ("click" | "rest")[] = Array.from({ length: ex.times }, () => [...Array(ex.click).fill("click"), ...Array(ex.rest).fill("rest")]).flat();
  const bars: Plan["bars"] = ["in", ...body, ...(ex.rest ? Array(ex.click).fill("click") : [])];
  const beats: Beat[] = [], countIn: Beat[] = [];
  bars.forEach((kind, bar) => {
    for (let k = 0; k < 4; k++) {
      const t = t0 + (bar * 4 + k) * spb;
      if (kind === "in") countIn.push({ i: countIn.length, bar, k, click: true, t });
      else beats.push({ i: beats.length, bar, k, click: kind === "click", t });
    }
  });
  return { beats, countIn, spb, bars };
}
