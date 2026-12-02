// Prints the full verification table, the measured window transfer and the per-frame benchmark (README numbers).
import { it } from "vitest";
import { vibrato, windowTransfer, contour } from "./analysis";
import { fmtRow, note, RATES, run, runAll, windowFor } from "./cases";
import { P } from "./params";
import * as S from "./test-signals";

it("report", () => {
  const lines: string[] = runAll().map(fmtRow);
  lines.push("", "Window transfer: measured width / true width (sawtooth A4, 50 c, −40 dB noise); raw | corrected | model");
  for (const mode of ["exercise", "free"] as const)
    for (const sr of RATES) {
      const ws = windowFor(sr, mode, 440);
      const row = [3, 5, 7, 8].map((rate) => {
        const s = note({ sr, cents: S.vib(rate, 50), len: 2.5 });
        const n = run(s.signal, sr, { ...s, windowSamples: ws }).held[0];
        const ct = contour(n, 440);
        const raw = vibrato(ct), cor = vibrato(ct, { windowSec: ws / sr });
        const w = (v: typeof raw) => (v.status === "ok" ? (v.widthCents / 50).toFixed(3) : v.status);
        return `${rate} Hz ${w(raw)} | ${w(cor)} | ${windowTransfer(rate, ws / sr).toFixed(3)}`;
      });
      lines.push(`  ${mode.padEnd(8)} ${sr} Hz, window ${((ws / sr) * 1000).toFixed(1)} ms:  ${row.join("   ")}`);
    }
  lines.push("", `Benchmark (Node ${(globalThis as { process?: { version: string } }).process?.version}): detection + segmentation per frame, plus analysis of the note`);
  for (const mode of ["exercise", "free"] as const)
    for (const sr of RATES) {
      const ws = windowFor(sr, mode, 440);
      const s = note({ sr, cents: S.vib(5, 50), len: 10 });
      run(s.signal, sr, { ...s, windowSamples: ws }); // warm-up
      const t0 = performance.now();
      const r = run(s.signal, sr, { ...s, windowSamples: ws });
      for (const n of r.held) vibrato(contour(n, 440), { windowSec: ws / sr });
      const per = (performance.now() - t0) / r.frames.length, budget = (P.hop.value / sr) * 1000;
      lines.push(`  ${mode.padEnd(8)} ${sr} Hz: ${per.toFixed(3)} ms per frame of ${budget.toFixed(2)} ms → ${((per / budget) * 100).toFixed(1)} % of real time`);
    }
  console.log(lines.join("\n"));
}, 120_000);
