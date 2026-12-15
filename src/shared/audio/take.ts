// One take of the tool bar's recorder, held in memory only: 16-bit chunks, a peak per 10 ms for the band, and a WAV
// to play it back. No DOM.

export const MAX_S = 300;
export const PEAK_MS = 10;

export class Take {
  private chunks: Int16Array[] = [];
  private peaks: number[] = [];
  private n = 0;
  private readonly perPeak: number;
  private readonly max: number;

  constructor(readonly sampleRate: number) {
    this.perPeak = Math.round((sampleRate * PEAK_MS) / 1000);
    this.max = MAX_S * sampleRate;
  }

  /** Appends a chunk (Float32, −1…1) as 16 bit; false once MAX_S is reached (the rest is dropped). */
  add(samples: Float32Array): boolean {
    const count = Math.min(samples.length, this.max - this.n);
    const out = new Int16Array(count);
    for (let i = 0; i < count; i++, this.n++) {
      const v = Math.max(-1, Math.min(1, samples[i]));
      out[i] = Math.round(v * 0x7fff);
      const k = Math.floor(this.n / this.perPeak);
      if (!(this.peaks[k] >= Math.abs(v))) this.peaks[k] = Math.abs(v);
    }
    if (count) this.chunks.push(out);
    return this.n < this.max;
  }

  get seconds(): number {
    return this.n / this.sampleRate;
  }

  /** Live band: n bars, the newest at n/2, each perBar peaks wide; right of the middle and before the start null (the zero line). */
  live(n: number, perBar: number): (number | null)[] {
    const mid = n / 2;
    return Array.from({ length: n }, (_, i) => {
      const k = this.peaks.length - (mid - i) * perBar;
      return i >= mid || k < 0 ? null : this.max0(k, k + perBar);
    });
  }

  /** The whole take squeezed into n bars, 0…1. */
  overview(n: number): number[] {
    const len = this.peaks.length;
    return Array.from({ length: n }, (_, i) => {
      const a = Math.floor((i / n) * len);
      return this.max0(a, Math.max(Math.floor(((i + 1) / n) * len), a + 1));
    });
  }

  /** A 16-bit mono WAV of everything recorded. */
  wav(): Blob {
    const head = new DataView(new ArrayBuffer(44));
    const text = (o: number, s: string) => [...s].forEach((c, i) => head.setUint8(o + i, c.charCodeAt(0)));
    const bytes = this.n * 2;
    text(0, "RIFF");
    head.setUint32(4, 36 + bytes, true);
    text(8, "WAVEfmt ");
    head.setUint32(16, 16, true);
    head.setUint16(20, 1, true); // PCM
    head.setUint16(22, 1, true); // mono
    head.setUint32(24, this.sampleRate, true);
    head.setUint32(28, this.sampleRate * 2, true);
    head.setUint16(32, 2, true);
    head.setUint16(34, 16, true);
    text(36, "data");
    head.setUint32(40, bytes, true);
    // the samples go in as they are: Int16Array is little-endian on every platform a browser runs on, as WAV wants
    return new Blob([head.buffer, ...this.chunks.map((c) => c.buffer as ArrayBuffer)], { type: "audio/wav" });
  }

  private max0(a: number, z: number): number {
    let p = 0;
    for (let j = Math.max(0, a); j < Math.min(z, this.peaks.length); j++) p = Math.max(p, this.peaks[j]);
    return p;
  }
}
