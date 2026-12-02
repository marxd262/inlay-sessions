// Phase 4: YIN (Notes) against pitchy (measuring layer) on the same signals, framed the way Notes reads its input
// (every 16 ms, a note counts after 3 equal frames). Prints a table; skipped in `npm test` (npm run compare:pitch).
import { PitchDetector } from "pitchy";
import { it } from "vitest";
import { P } from "../measure/params";
import * as S from "../measure/test-signals";
import { windowSamplesFor } from "../measure/tracker";
import { bufferSizeFor } from "./input";
import { yin } from "./pitch";

const run = import.meta.env.MODE === "compare"; // npm run compare:pitch
const SR = 48000, HOP = 768, PRE = 0.3, LEN = 1.2, STABLE = 3;
const NOTES = [40, 45, 50, 55, 59, 64, 69, 76, 81, 88]; // E2 … E6
const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const cents = (hz: number, m: number) => 1200 * Math.log2(hz / midiHz(m));

type Detector = { name: string; window: number; detect(win: Float32Array): number | null };
const pd = PitchDetector.forFloat32Array(windowSamplesFor(SR));
const DETECTORS: Detector[] = [
  { name: "YIN (Notes)", window: bufferSizeFor(SR), detect: (w) => yin(w, SR)?.hz ?? null },
  { name: "pitchy (measure)", window: windowSamplesFor(SR), detect: (w) => { const [hz, c] = pd.findPitch(w, SR); return c >= P.clarityMin.value && hz > 0 ? hz : null; } },
];

function signal(synth: "ks" | "saw", m: number, noiseDb: number) {
  const gen = synth === "ks" ? S.ks : S.saw;
  const x = gen({ sr: SR, dur: PRE + LEN, f0: midiHz(m), start: PRE, len: LEN });
  const active = x.subarray(Math.round(PRE * SR));
  return S.addNoise(x, noiseDb, 11, S.rms(active)).signal;
}

function measure(d: Detector, x: Float32Array, m: number) {
  let streak = 0, latencyMs: number | null = null, falseInNoise = 0, noiseFrames = 0, noiseStreak = 0, lastNoise = -1, falseStable = 0, sustained = 0, correct = 0, us = 0, calls = 0;
  const errs: number[] = [];
  for (let end = d.window; end <= x.length; end += HOP) {
    const t0 = performance.now();
    const hz = d.detect(x.subarray(end - d.window, end));
    us += (performance.now() - t0) * 1000;
    calls++;
    const t = end / SR - PRE; // time since the pluck, at the end of the window
    if (end / SR <= PRE) {
      noiseFrames++;
      if (hz !== null) falseInNoise++;
      const nm = hz === null ? -1 : Math.round(69 + 12 * Math.log2(hz / 440));
      noiseStreak = nm >= 0 && nm === lastNoise ? noiseStreak + 1 : nm >= 0 ? 1 : 0;
      lastNoise = nm;
      if (noiseStreak === STABLE) falseStable++; // a note Notes would show although nothing is played
      continue;
    }
    const ok = hz !== null && Math.round(69 + 12 * Math.log2(hz / 440)) === m;
    streak = ok ? streak + 1 : 0;
    if (streak === STABLE && latencyMs === null) latencyMs = t * 1000;
    if (t >= 0.3 && t <= 1.0) {
      sustained++;
      if (ok) { correct++; errs.push(Math.abs(cents(hz!, m))); }
    }
  }
  errs.sort((a, b) => a - b);
  return { latencyMs, correctShare: correct / sustained, medianErr: errs.length ? errs[errs.length >> 1] : NaN, falseShare: noiseFrames ? falseInNoise / noiseFrames : 0, falseStable, usPerCall: us / calls };
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

it.skipIf(!run)("YIN vs pitchy", () => {
  const lines = ["detector | signal | latency median / max ms | not found | correct frames | median error c | false in noise (frames / stable notes) | µs per frame"];
  for (const synth of ["ks", "saw"] as const)
    for (const noiseDb of [-40, -20])
      for (const d of DETECTORS) {
        const rs = NOTES.map((m) => measure(d, signal(synth, m, noiseDb), m));
        const lat = rs.map((r) => r.latencyMs).filter((v): v is number => v !== null);
        lines.push([d.name, `${synth} ${noiseDb} dB`, `${median(lat).toFixed(0)} / ${Math.max(...lat).toFixed(0)}`, `${rs.length - lat.length}/${rs.length}`,
          `${(Math.min(...rs.map((r) => r.correctShare)) * 100).toFixed(0)}–${(median(rs.map((r) => r.correctShare)) * 100).toFixed(0)} %`,
          median(rs.map((r) => r.medianErr)).toFixed(2), `${(Math.max(...rs.map((r) => r.falseShare)) * 100).toFixed(0)} % / ${rs.reduce((a, r) => a + r.falseStable, 0)}`, median(rs.map((r) => r.usPerCall)).toFixed(0)].join(" | "));
        if (synth === "ks" && noiseDb === -40) lines.push(`  per note: ${NOTES.map((m, i) => `${m}:${rs[i].latencyMs?.toFixed(0) ?? "–"}ms/${(rs[i].correctShare * 100).toFixed(0)}%`).join(" ")}`);
      }
  console.log(lines.join("\n"));
}, 120_000);
