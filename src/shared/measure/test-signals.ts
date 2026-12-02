// Synthetic test signals. All are deterministic (seeded noise).
// Test parameters (levels, durations) are test settings, not claims about real guitars.

export function rng(seed = 1): () => number {
  // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gauss(r: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
}

/** Contour helpers: cents as a function of time since the note start. */
export const vib = (rate: number, width: number, trough = 0) => (t: number): number => trough + (width / 2) * (1 - Math.cos(2 * Math.PI * rate * t));
/** Vibrato with explicit cycle lengths (full cycles, starting at a trough). */
export function vibCycles(periods: number[], width: number, trough = 0): (t: number) => number {
  const starts = [0];
  for (const p of periods) starts.push(starts[starts.length - 1] + p);
  return (t: number) => {
    let k = 0;
    while (k < periods.length - 1 && t >= starts[k + 1]) k++;
    const ph = Math.min(1, (t - starts[k]) / periods[k]);
    return trough + (width / 2) * (1 - Math.cos(2 * Math.PI * ph));
  };
}

function rms(x: Float32Array, a = 0, b = x.length): number {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
}

/**
 * Additive sawtooth: harmonics 1…N up to 0.45 × sr (N fixed from the highest instantaneous pitch),
 * amplitude 1/n; FM by integrating the instantaneous frequency into the phase. Harmonics by the Chebyshev
 * recursion sin(kφ) = 2cos φ · sin((k−1)φ) − sin((k−2)φ).
 */
export function saw({ sr, dur, f0, cents = () => 0, start = 0, len = dur - start, amp = 0.3, fundDb = 0 }: SynthOpts): Float32Array {
  const out = new Float32Array(Math.round(dur * sr));
  const n0 = Math.round(start * sr), n1 = Math.min(out.length, Math.round((start + len) * sr));
  let fmax = 0;
  for (let i = n0; i < n1; i += 64) fmax = Math.max(fmax, f0 * 2 ** (cents((i - n0) / sr) / 1200));
  const N = Math.max(1, Math.floor((0.45 * sr) / fmax));
  const g1 = 10 ** (fundDb / 20);
  let ph = 0;
  for (let i = n0; i < n1; i++) {
    const f = f0 * 2 ** (cents((i - n0) / sr) / 1200);
    const s1 = Math.sin(ph), c1 = Math.cos(ph);
    let sPrev = 0, sCur = s1, acc = g1 * s1;
    for (let k = 2; k <= N; k++) {
      const sNext = 2 * c1 * sCur - sPrev;
      sPrev = sCur;
      sCur = sNext;
      acc += sCur / k;
    }
    out[i] = amp * acc * 0.55;
    ph += (2 * Math.PI * f) / sr;
    if (ph > 2 * Math.PI) ph -= 2 * Math.PI;
  }
  return out;
}

/**
 * Karplus–Strong plucked string with Jaffe & Smith (1983) tuning: the loop is a delay line of N samples,
 * the two-point average (0.5 sample delay) and a first-order allpass for the fractional rest d, with
 * C = (1 − d)/(1 + d). N + 0.5 + d = sr / f. d is kept in [0.1, 1.1) as J&S recommend, so C stays away
 * from −1. FM modulates the delay: d and N follow the instantaneous pitch.
 */
export function ks({ sr, dur, f0, cents = () => 0, start = 0, len = dur - start, amp = 0.3, seed = 7, g = 0.9995 }: SynthOpts): Float32Array {
  const out = new Float32Array(Math.round(dur * sr));
  const n0 = Math.round(start * sr), n1 = Math.min(out.length, Math.round((start + len) * sr));
  const r = rng(seed);
  const maxD = Math.ceil(sr / (f0 * 2 ** (-400 / 1200))) + 4;
  const line = new Float32Array(maxD * 2 + 8);
  const L = line.length;
  let w = 0, apX = 0, apY = 0;
  const P0 = sr / f0 - 0.5;
  // excitation: one period of white noise, mean removed
  const ex = Array.from({ length: Math.round(P0) }, () => r() * 2 - 1);
  const m = ex.reduce((a, b) => a + b, 0) / ex.length;
  for (let i = 0; i < ex.length; i++) ex[i] -= m;
  for (let i = n0; i < n1; i++) {
    const f = f0 * 2 ** (cents((i - n0) / sr) / 1200);
    const Pd = sr / f - 0.5;
    const N = Math.floor(Pd - 0.1), d = Pd - N, C = (1 - d) / (1 + d);
    const k = i - n0;
    const a = line[(w - N + L) % L], b = line[(w - N - 1 + L) % L];
    const avg = 0.5 * (a + b);
    const ap = C * avg + apX - C * apY;
    apX = avg;
    apY = ap;
    const y = (k < ex.length ? ex[k] : 0) + g * ap;
    line[w] = y;
    w = (w + 1) % L;
    out[i] = amp * y;
  }
  return out;
}

export function addNoise(x: Float32Array, dbRel: number, seed = 3, ref: number | null = null) {
  const r = rng(seed);

  const s = ref ?? rms(x.filter((v) => v !== 0));
  const n = s * 10 ** (dbRel / 20);
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] + n * gauss(r);
  return { signal: y, noiseRms: n };
}
export function noise(sr: number, dur: number, level: number, seed = 5): Float32Array {
  const r = rng(seed), y = new Float32Array(Math.round(sr * dur));
  for (let i = 0; i < y.length; i++) y[i] = level * gauss(r);
  return y;
}
/** Mains hum: fundamental plus harmonics up to 1 kHz, amplitude 1/n. */
export function hum(sr: number, dur: number, f: number, level = 0.01): Float32Array {
  const y = new Float32Array(Math.round(sr * dur));
  for (let i = 0; i < y.length; i++) {
    let s = 0;
    for (let k = 1; k * f <= 1000; k++) s += Math.sin((2 * Math.PI * k * f * i) / sr) / k;
    y[i] = level * s;
  }
  return y;
}
/** Metronome-like click: a 1 kHz sine of 30 ms with 2 ms ramps. */
export function addClicks(x: Float32Array, sr: number, times: number[], amp: number): Float32Array {
  const y = Float32Array.from(x), n = Math.round(0.03 * sr), ramp = Math.round(0.002 * sr);
  for (const t of times) {
    const i0 = Math.round(t * sr);
    for (let k = 0; k < n && i0 + k < y.length; k++) {
      const env = Math.min(1, k / ramp, (n - k) / ramp);
      y[i0 + k] += amp * env * Math.sin((2 * Math.PI * 1000 * k) / sr);
    }
  }
  return y;
}
export function concat(...xs: Float32Array[]): Float32Array {
  const y = new Float32Array(xs.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of xs) { y.set(x, o); o += x.length; }
  return y;
}
export { rms };
export type SynthOpts = { sr: number; dur: number; f0: number; cents?: (t: number) => number; start?: number; len?: number; amp?: number; fundDb?: number; seed?: number; g?: number };
