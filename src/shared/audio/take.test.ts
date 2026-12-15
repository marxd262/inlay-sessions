import { describe, expect, it } from "vitest";
import { MAX_S, Take } from "./take";
import { tone } from "./test-signals";

const SR = 48000;
function feed(take: Take, x: Float32Array) {
  let ok = true;
  for (let i = 0; i < x.length; i += 512) ok = take.add(x.subarray(i, i + 512));
  return ok;
}

describe("Take", () => {
  it("stores what it gets", async () => {
    const take = new Take(SR);
    feed(take, tone(220, { n: SR }));
    expect(take.seconds).toBe(1);
    const b = new DataView(await take.wav().arrayBuffer());
    expect(b.byteLength).toBe(44 + 96000);
    const str = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => b.getUint8(o + i)));
    expect([str(0), str(8), str(12), str(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
    expect(b.getUint32(4, true)).toBe(36 + 96000);
    expect(b.getUint16(20, true)).toBe(1); // PCM
    expect(b.getUint16(22, true)).toBe(1); // mono
    expect(b.getUint32(24, true)).toBe(SR);
    expect(b.getUint32(28, true)).toBe(SR * 2);
    expect(b.getUint16(34, true)).toBe(16);
    expect(b.getUint32(40, true)).toBe(96000);
  });

  it("clips to 16 bit", async () => {
    const take = new Take(SR);
    take.add(Float32Array.from([1.5, -1.5, 0.5]));
    const b = new DataView(await take.wav().arrayBuffer());
    expect([b.getInt16(44, true), b.getInt16(46, true), b.getInt16(48, true)]).toEqual([0x7fff, -0x7fff, Math.round(0.5 * 0x7fff)]);
  });

  it("stops at five minutes", () => {
    const take = new Take(SR);
    const second = new Float32Array(SR);
    let ok = true;
    for (let s = 0; s < MAX_S - 1; s++) ok = take.add(second);
    expect(ok).toBe(true);
    expect(take.add(new Float32Array(SR * 2))).toBe(false);
    expect(take.seconds).toBe(MAX_S);
    expect(take.add(second)).toBe(false);
    expect(take.seconds).toBe(MAX_S);
  });

  it("live band: the newest in the middle, the zero line ahead and before the start", () => {
    const take = new Take(SR);
    feed(take, new Float32Array(SR));
    feed(take, tone(220, { n: SR / 2 }));
    const bars = take.live(96, 5);
    expect(bars.slice(48).every((b) => b === null)).toBe(true);
    expect(bars.slice(38, 48).every((b) => b !== null && b > 0.9)).toBe(true);
    expect(bars.slice(18, 38)).toEqual(Array(20).fill(0));
    expect(bars.slice(0, 18).every((b) => b === null)).toBe(true);
  });

  it("overview: the whole take in n bars", () => {
    const take = new Take(SR);
    feed(take, new Float32Array(SR));
    feed(take, tone(220, { n: SR }));
    const bars = take.overview(96);
    expect(bars).toHaveLength(96);
    expect(Math.max(...bars.slice(0, 47))).toBe(0);
    expect(Math.min(...bars.slice(49))).toBeGreaterThan(0.9);
    const short = new Take(SR);
    short.add(tone(220, { n: 480 * 10 })); // ten peaks for 96 bars
    expect(short.overview(96).every((b) => b > 0.5)).toBe(true);
  });
});
