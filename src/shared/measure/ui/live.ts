// Live analysis (tracker fed by the input) and the scrolling pitch curve of the last 5 s.
import { engine } from "../engine";
import { findExtrema, type Extremum } from "../analysis";
import { centsOf, hzToMidi, midiToHz, noteName } from "../notes";
import { createTracker, type Frame, type Note, type Tracker } from "../tracker";
import { P } from "../params";

export const VIEW_SEC = 5; // spec: the last 5 s

/** Legend marks drawn like the canvas: target line, zone, bend line, peak marker, measurement window. */
const SW = {
  line: `<svg width="16" height="10" aria-hidden="true"><line x1="0" y1="5" x2="16" y2="5" stroke="var(--accent)" stroke-width="1.5"/></svg>`,
  zone: `<svg width="16" height="10" aria-hidden="true"><rect x="0" y="1" width="16" height="8" fill="var(--band)"/></svg>`,
  bend: `<svg width="16" height="10" aria-hidden="true"><line x1="0" y1="5" x2="16" y2="5" stroke="var(--accent)" stroke-width="1.5" stroke-dasharray="6 4"/></svg>`,
  mark: `<svg width="16" height="10" aria-hidden="true"><path d="M4 9l4-7 4 7z" fill="var(--text2)"/></svg>`,
  window: `<svg width="16" height="10" aria-hidden="true"><rect x="0.5" y="0.5" width="15" height="9" fill="none" stroke="var(--line-hover)"/></svg>`,
};
export const legend = (items: [keyof typeof SW, string][]) => `<div class="legend">${items.map(([k, t]) => `<span>${SW[k]}${t}</span>`).join("")}</div>`;

export type Ref = { hz: number } | null;
export type Point = { t: number; c: number; note: number };

export type Live = {
  tracker: Tracker;
  points: Point[];
  lastFrame: Frame | null;
  stop(): Note | null;
};

/** Starts a tracker on the open input. refAt(t) gives the display reference for a frame (null: not drawn). */
export function startLive(o: {
  windowSamples: number;
  floorRms: number;
  isMasked?: (t: number) => boolean;
  refAt: (t: number, current: { attackTime: number; frames: Frame[] } | null) => Ref;
  onNote?: (n: Note) => void;
}): Live {
  const tracker = createTracker({ sampleRate: engine.state.sampleRate, floorRms: o.floorRms, windowSamples: o.windowSamples, isMasked: o.isMasked });
  const live: Live = { tracker, points: [], lastFrame: null, stop: () => null };
  let noteNo = 0, inNote = false;
  const off = engine.onChunk((ch) => {
    const r = tracker.push(ch.samples, ch.frame, (f) => {
      live.lastFrame = f;
      const cur = tracker.segmenter.current;
      if (cur && !inNote) noteNo++;
      inNote = !!cur;
      const ref = cur && f.v && !f.dropped && !f.masked ? o.refAt(f.t, cur) : null;
      live.points.push({ t: f.t, c: ref ? centsOf(f.hzF!, ref.hz) : NaN, note: cur ? noteNo : -1 });
    });
    const cut = engine.now - VIEW_SEC - 1;
    while (live.points.length && live.points[0].t < cut) live.points.shift();
    for (const n of r.notes) o.onNote?.(n);
  });
  live.stop = () => {
    off();
    const n = tracker.flush();
    if (n) o.onNote?.(n);
    return n;
  };
  return live;
}

/** Note name and cents of the latest voiced frame against equal temperament at a4, or null when nothing sounds. */
export function pitchOf(f: Frame | null, a4: number, thr: number): { name: string; cents: number } | null {
  if (!f || f.clarity < P.clarityMin.value || f.rms < thr || !(f.hz > 0)) return null;
  const m = Math.round(hzToMidi(f.hz, a4));
  return { name: noteName(m), cents: centsOf(f.hz, midiToHz(m, a4)) };
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export type Zone = { lo: number; hi: number; label: string };
/** A note's measurement window: where its zones apply; its status once graded. */
export type CurveWindow = { t0: number; t1: number; label: string; zones: Zone[]; bendCents?: number; status?: "pass" | "near" | "miss" | "wait" };

export type CurveState = {
  /** Visible time span (t1 = now for the live view). */
  t0: number;
  t1: number;
  points: Point[];
  yMin: number;
  yMax: number;
  /** Zones over the whole width (free play); exercises give them per window. */
  zones?: Zone[];
  windows?: CurveWindow[];
  /** Click times as heard (latency added). */
  clicks?: number[];
};

const MARK = { pass: "✓", near: "≈", miss: "✗", wait: "…" };

/** Draws the curve at device pixel ratio. Extrema are found per note on the visible points. */
export function drawCurve(canvas: HTMLCanvasElement, s: CurveState) {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext("2d");
  if (!g) return; // no 2D canvas (a blocked context, or a test DOM)
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const padL = 44, padR = s.zones || s.windows ? 72 : 8, padT = s.windows ? 24 : 8, padB = 8; // zone labels live in the right margin
  const x = (t: number) => padL + ((t - s.t0) / (s.t1 - s.t0)) * (w - padL - padR);
  const y = (c: number) => padT + ((s.yMax - c) / (s.yMax - s.yMin)) * (h - padT - padB);
  const C = { text: css("--text"), text2: css("--text2"), muted: css("--muted"), line: css("--line-strong"), faint: css("--line"), accent: css("--accent"), band: css("--band"), ok: css("--ok"), near: css("--near"), bad: css("--bad") };
  g.font = `12px ${getComputedStyle(document.body).fontFamily}`;
  g.textBaseline = "middle";
  g.textAlign = "right";
  const step = s.yMax - s.yMin > 300 ? 100 : 50;
  for (let c = Math.ceil(s.yMin / step) * step; c <= s.yMax; c += step) {
    g.strokeStyle = C.faint;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(padL, Math.round(y(c)) + 0.5);
    g.lineTo(w - padR, Math.round(y(c)) + 0.5);
    g.stroke();
    g.fillStyle = C.muted;
    g.textAlign = "right";
    g.fillText(`${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(c)}`, padL - 8, y(c));
  }
  const clipX = (t: number) => Math.max(padL, Math.min(w - padR, x(t)));
  const drawZones = (zs: Zone[], a: number, b: number) => {
    const x0 = clipX(a), x1 = clipX(b);
    if (x1 - x0 < 1) return;
    for (const z of zs) {
      g.fillStyle = C.band;
      g.fillRect(x0, y(z.hi), x1 - x0, Math.max(2, y(z.lo) - y(z.hi)));
    }
  };
  if (s.zones) drawZones(s.zones, s.t0, s.t1);
  // measurement windows: a frame, the label on top, their zones and bend line inside
  for (const win of s.windows ?? []) {
    if (win.t1 < s.t0 || win.t0 > s.t1) continue;
    const x0 = clipX(win.t0), x1 = clipX(win.t1);
    drawZones(win.zones, win.t0, win.t1);
    g.strokeStyle = C.line;
    g.lineWidth = 1;
    g.strokeRect(Math.round(x0) + 0.5, padT + 0.5, Math.max(0, Math.round(x1 - x0) - 1), h - padT - padB - 1);
    if (win.bendCents) {
      g.strokeStyle = C.accent;
      g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(x0, y(win.bendCents));
      g.lineTo(x1, y(win.bendCents));
      g.stroke();
      g.setLineDash([]);
    }
    if (x1 - x0 > 30) {
      g.textAlign = "left";
      g.fillStyle = C.text2;
      g.fillText(win.label, x0 + 6, padT / 2);
      if (win.status) {
        g.fillStyle = win.status === "pass" ? C.ok : win.status === "near" ? C.near : win.status === "miss" ? C.bad : C.muted;
        g.fillText(MARK[win.status], x0 + 6 + g.measureText(win.label + " ").width, padT / 2);
      }
    }
  }
  // labels of the zones at the right edge (the current note), pushed apart where they would overlap
  const atRight = s.zones ?? [...(s.windows ?? [])].reverse().find((win) => win.t0 < s.t1 && win.t1 > s.t0)?.zones ?? [];
  let prev = -Infinity;
  g.textAlign = "left";
  g.fillStyle = C.text2;
  for (const z of [...atRight].sort((a, b) => b.hi - a.hi)) {
    const ly = Math.max(prev + 13, (y(z.hi) + y(z.lo)) / 2);
    g.fillText(z.label, w - padR + 6, ly);
    prev = ly;
  }
  for (const ct of s.clicks ?? []) {
    const tx = x(ct);
    if (tx < padL || tx > w - padR) continue;
    g.strokeStyle = C.line;
    g.setLineDash([2, 4]);
    g.beginPath();
    g.moveTo(Math.round(tx) + 0.5, padT);
    g.lineTo(Math.round(tx) + 0.5, h - padB);
    g.stroke();
    g.setLineDash([]);
  }
  // the target pitch
  g.strokeStyle = C.accent;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(padL, y(0));
  g.lineTo(w - padR, y(0));
  g.stroke();
  // curve, broken where there is no pitch and between notes
  const vis = s.points.filter((p) => p.t >= s.t0 && p.t <= s.t1);
  g.strokeStyle = C.text;
  g.lineWidth = 2;
  g.lineJoin = "round";
  g.beginPath();
  let pen = false, last = -1;
  for (const p of vis) {
    if (Number.isNaN(p.c)) {
      pen = false;
      continue;
    }
    if (p.note !== last) pen = false;
    const cy = Math.max(padT, Math.min(h - padB, y(p.c)));
    if (pen) g.lineTo(x(p.t), cy);
    else g.moveTo(x(p.t), cy);
    pen = true;
    last = p.note;
  }
  g.stroke();
  // peaks and troughs per note
  const byNote = new Map<number, Point[]>();
  for (const p of vis) if (!Number.isNaN(p.c) && p.note >= 0) byNote.set(p.note, [...(byNote.get(p.note) ?? []), p]);
  g.fillStyle = C.text2;
  for (const ps of byNote.values()) {
    const ex: Extremum[] = findExtrema(ps.map((p) => p.t), ps.map((p) => p.c));
    for (const e of ex) {
      const ex0 = x(e.t), ey = y(e.c), d = e.type === "peak" ? -1 : 1;
      g.beginPath();
      g.moveTo(ex0, ey + d * 4);
      g.lineTo(ex0 - 4, ey + d * 10);
      g.lineTo(ex0 + 4, ey + d * 10);
      g.closePath();
      g.fill();
    }
  }
}

/** Points of a function of time since t0 (example curves). */
export function sample(f: (t: number) => number, t0: number, t1: number, note: number, dt = 0.005): Point[] {
  const out: Point[] = [];
  for (let t = t0; t < t1; t += dt) out.push({ t, c: f(t - t0), note });
  return out;
}

/**
 * Runs `go` once the input is quieter than `limit` (RMS). After tuning a string may still ring: measured from there it would be a take.
 * Returns what calls it off.
 */
export function whenQuiet(limit: number, go: () => void): () => void {
  const off = engine.onChunk(({ samples }) => {
    if (Math.sqrt(samples.reduce((a, v) => a + v * v, 0) / samples.length) >= limit) return;
    off();
    go();
  });
  return off;
}
