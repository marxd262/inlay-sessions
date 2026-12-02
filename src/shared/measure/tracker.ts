// pitchy (MIT) and fft.js (MIT): license notice in index.html, kept in the build.
// Frames (MPM pitch + RMS per window) and note segmentation. Pure: no DOM, no Web Audio.
import { PitchDetector } from "pitchy";
import { P } from "./params";
import { median } from "./stats";

export type Frame = {
  /** Window centre in AudioContext seconds. */
  t: number;
  hz: number;
  clarity: number;
  /** RMS of the whole analysis window. */
  rms: number;
  /** RMS of the central short window (one period of the lowest pitch): localises attacks and ends. */
  rmsS: number;
  /** Set by the segmenter inside a note. */
  v?: boolean;
  hzF?: number;
  masked?: boolean;
  dropped?: boolean;
};
export type Note = { attackTime: number; endTime: number; frames: Frame[]; held: boolean; maskedShare: number };

const db = (x: number) => 20 * Math.log10(x);

/** Window length: windowPeriods periods of the lowest expected pitch, at least windowMinSec. */
export function windowSamplesFor(sampleRate: number, lowestHz = P.minHz.value): number {
  return Math.round(sampleRate * Math.max(P.windowMinSec.value, P.windowPeriods.value / lowestHz));
}
export const shortSamplesFor = (sampleRate: number) => Math.ceil(sampleRate / P.minHz.value);

export function createFrameAnalyzer(o: { sampleRate: number; windowSamples?: number; hop?: number }) {
  const sr = o.sampleRate, W = o.windowSamples ?? windowSamplesFor(sr), hop = o.hop ?? P.hop.value;
  const S = Math.min(W, shortSamplesFor(sr));
  const det = PitchDetector.forFloat32Array(W);
  let buf = new Float32Array(W * 4), bufStart = -1, bufLen = 0, next = 0;
  /** startFrame: absolute sample index of samples[0] (AudioContext frame). A gap restarts the framing. */
  function push(samples: Float32Array, startFrame: number, onFrame: (f: Frame) => void) {
    if (bufStart < 0 || startFrame !== bufStart + bufLen) {
      bufStart = startFrame;
      bufLen = 0;
      next = startFrame;
    }
    if (bufLen + samples.length > buf.length) {
      const nb = new Float32Array(Math.max(buf.length * 2, bufLen + samples.length));
      nb.set(buf.subarray(0, bufLen));
      buf = nb;
    }
    buf.set(samples, bufLen);
    bufLen += samples.length;
    while (next + W <= bufStart + bufLen) {
      const off = next - bufStart, win = buf.subarray(off, off + W);
      let [hz, clarity] = det.findPitch(win, sr);
      if (!Number.isFinite(hz) || hz <= 0) hz = clarity = 0;
      let sq = 0, sqS = 0;
      for (let i = 0; i < W; i++) sq += win[i] * win[i];
      const s0 = (W - S) >> 1;
      for (let i = s0; i < s0 + S; i++) sqS += win[i] * win[i];
      onFrame({ t: (next + W / 2) / sr, hz, clarity, rms: Math.sqrt(sq / W), rmsS: Math.sqrt(sqS / S) });
      next += hop;
    }
    const used = next - bufStart;
    if (used > 0) {
      buf.copyWithin(0, used, bufLen);
      bufStart += used;
      bufLen -= used;
    }
  }
  return { push, windowSamples: W, hop, sampleRate: sr, shortSamples: S };
}

export type SegmenterOpts = {
  sampleRate: number;
  windowSamples: number;
  hop: number;
  shortSamples: number;
  floorRms: number;
  isMasked?: (t: number) => boolean;
};

/**
 * Notes from frames, per spec: attack = first voiced frame followed by ≥ 30 ms of voiced frames within ±50 c of
 * their median; end = RMS under the floor or voicing gone > 60 ms, at the first frame of the drop. Boundaries are
 * then placed with the short RMS (README › Decisions), and a sudden RMS jump starts a new note (re-pluck).
 */
export function createSegmenter(o: SegmenterOpts) {
  const hopSec = o.hop / o.sampleRate, winSec = o.windowSamples / o.sampleRate, halfShort = o.shortSamples / 2 / o.sampleRate;
  const floor = Math.max(o.floorRms, P.floorMinRms.value);
  const thr = floor * 10 ** (P.marginDb.value / 20);
  const isMasked = o.isMasked ?? (() => false);
  const recent: Frame[] = [];
  const lookback = Math.ceil((2 * winSec + P.attackStableSec.value) / hopSec) + 4;
  let cand: Frame[] = [];
  let note: { frames: Frame[]; attackTime: number; logs: number[]; dropStart: number } | null = null;
  let repluck = false;

  const voicedRaw = (f: Frame) => f.clarity >= P.clarityMin.value && f.rms >= thr && f.hz > 0;
  const inRange = (hz: number) => hz >= P.minHz.value && hz <= P.maxHz.value;
  const consistent = (fs: Frame[]) => {
    const med = median(fs.map((f) => Math.log2(f.hz)));
    return fs.every((f) => Math.abs(1200 * (Math.log2(f.hz) - med)) <= P.attackCents.value);
  };
  const remember = (lc: number) => {
    note!.logs.push(lc);
    if (note!.logs.length > P.runningMedianFrames.value) note!.logs.shift();
  };

  /** The run of frames with short RMS ≥ threshold that contains (or follows) the first candidate frame; its
   *  first frame's short window just reached the onset, so the onset lies half a short window later. */
  function refineAttack(first: Frame): number {
    let k = recent.indexOf(first);
    if (k < 0) return first.t;
    while (k < recent.length - 1 && recent[k].rmsS < thr) k++;
    while (k > 0 && recent[k - 1].rmsS >= thr && first.t - recent[k - 1].t <= winSec) k--;
    return recent[k].rmsS >= thr ? recent[k].t + halfShort : first.t;
  }

  function endNote(endIdx: number): Note {
    const n = note!, fs = n.frames;
    let endTime = endIdx < fs.length ? fs[endIdx].t : fs[fs.length - 1].t + hopSec;
    // walk back over frames whose short RMS already fell: the first of them ends the note, half a short window earlier
    let i = Math.min(endIdx, fs.length) - 1, walked = false;
    while (i > 0 && fs[i].rmsS < thr && endTime - fs[i].t <= winSec) { endTime = fs[i--].t; walked = true; }
    if (walked) endTime = Math.max(n.attackTime, endTime - halfShort);
    const frames = fs.filter((f) => f.t < endTime);
    const masked = frames.filter((f) => f.masked).length;
    note = null;
    return { attackTime: n.attackTime, endTime, frames, held: endTime - n.attackTime >= P.minHeldSec.value, maskedShare: frames.length ? masked / frames.length : 0 };
  }

  function startNote(attackTime: number) {
    note = { frames: [], attackTime, logs: [], dropStart: -1 };
    for (const f of cand) {
      f.v = true;
      f.hzF = f.hz;
      note.frames.push(f);
      remember(Math.log2(f.hz));
    }
    cand = [];
  }

  function push(f: Frame): Note | null {
    f.masked = isMasked(f.t);
    recent.push(f);
    if (recent.length > lookback) recent.shift();
    if (note) return inNote(f);
    if (f.masked) return null;
    if (!(voicedRaw(f) && inRange(f.hz))) {
      cand = [];
      repluck = false;
      return null;
    }
    cand.push(f);
    while (cand.length > 1 && !consistent(cand)) {
      cand.shift();
      repluck = false;
    }
    if (cand[cand.length - 1].t - cand[0].t >= P.attackStableSec.value) {
      startNote(repluck ? cand[0].t : refineAttack(cand[0]));
      repluck = false;
    }
    return null;
  }

  function inNote(f: Frame): Note | null {
    const n = note!, fs = n.frames;
    if (f.masked) {
      f.v = false;
      fs.push(f);
      return null;
    }
    if (voicedRaw(f)) {
      // octave/harmonic errors: fold by 2 or 3 towards the running median, else drop the pitch
      const med = median(n.logs), lc = Math.log2(f.hz);
      f.hzF = f.hz;
      if (Math.abs(1200 * (lc - med)) > P.foldCents.value) {
        let best: { k: number; d: number } | null = null;
        for (const k of [2, 3, 1 / 2, 1 / 3]) {
          const d = Math.abs(1200 * (lc + Math.log2(k) - med));
          if (d <= P.foldCents.value && (!best || d < best.d)) best = { k, d };
        }
        if (best) f.hzF = f.hz * best.k;
        else f.dropped = true;
      }
      if (!f.dropped && !inRange(f.hzF)) f.dropped = true;
      // a new pluck on a still-sounding string: the short RMS jumps
      const ref = median(fs.filter((g) => g.t >= f.t - P.repluckRefSec.value).map((g) => g.rmsS));
      if (fs.length && ref > 0 && db(f.rmsS / ref) >= P.repluckDb.value) {
        const out = endNote(fs.length);
        out.endTime = Math.min(out.endTime, f.t);
        cand = [f];
        repluck = true;
        return out;
      }
      n.dropStart = -1;
      f.v = true;
      fs.push(f);
      if (!f.dropped) remember(Math.log2(f.hzF));
      return null;
    }
    f.v = false;
    fs.push(f);
    if (n.dropStart < 0) n.dropStart = fs.length - 1;
    if (f.rms < floor || f.t - fs[n.dropStart].t > P.dropSec.value) return endNote(n.dropStart);
    return null;
  }

  return {
    push,
    flush: (): Note | null => (note ? endNote(note.dropStart >= 0 ? note.dropStart : note.frames.length) : null),
    threshold: thr,
    floor,
    get current() {
      return note;
    },
  };
}

export type Tracker = ReturnType<typeof createTracker>;

/** Samples → frames → notes: the same path for the live app and the tests. */
export function createTracker(o: { sampleRate: number; floorRms: number; windowSamples?: number; isMasked?: (t: number) => boolean }) {
  const fa = createFrameAnalyzer(o);
  const seg = createSegmenter({ ...o, windowSamples: fa.windowSamples, hop: fa.hop, shortSamples: fa.shortSamples });
  return {
    push(samples: Float32Array, startFrame: number, onFrame?: (f: Frame) => void) {
      const frames: Frame[] = [], notes: Note[] = [];
      fa.push(samples, startFrame, (f) => {
        frames.push(f);
        const n = seg.push(f);
        onFrame?.(f);
        if (n) notes.push(n);
      });
      return { frames, notes };
    },
    flush: () => seg.flush(),
    segmenter: seg,
    windowSamples: fa.windowSamples,
    sampleRate: o.sampleRate,
  };
}

/** Noise floor (Setup, strings muted): the loudest window RMS of the recording. */
export function measureFloor(frames: Frame[]): number {
  let m = 0;
  for (const f of frames) m = Math.max(m, f.rms);
  return Math.max(m, P.floorMinRms.value);
}
