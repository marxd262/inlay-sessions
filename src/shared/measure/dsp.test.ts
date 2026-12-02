// The spec's verification tests (src/dsp/cases.ts) at 44.1 and 48 kHz, in exercise and free-play mode.
import { describe, expect, it } from "vitest";
import { cases, fmtRow, runAll } from "./cases";

describe("verification", () => {
  for (const c of cases) {
    it(c.id, () => {
      const rows = runAll((x) => x === c);
      const failed = rows.filter((r) => !r.pass);
      if (failed.length) console.log(failed.map(fmtRow).join("\n"));
      expect(failed.map(fmtRow)).toEqual([]);
    });
  }
});
