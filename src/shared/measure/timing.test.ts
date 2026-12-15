import { describe, expect, it } from "vitest";
import { P } from "./params";
import { isOnset } from "./timing";

describe("onset rule", () => {
  it("an onset is a rise over the threshold or a jump by repluckDb while sounding", () => {
    expect(isOnset(0.001, 0.02, 0.01)).toBe(true);
    expect(isOnset(0.02, 0.03, 0.01)).toBe(false);
    expect(isOnset(0.02, 0.02 * 10 ** ((P.repluckDb.value + 0.1) / 20), 0.01)).toBe(true);
    expect(isOnset(0.02, 0, 0.01)).toBe(false);
  });
});
