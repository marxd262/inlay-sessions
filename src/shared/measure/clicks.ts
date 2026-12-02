// Metronome clicks with the lookahead pattern from Chris Wilson, "A Tale of Two Clocks": a JS timer wakes up every
// 25 ms and schedules on the AudioContext clock every click due in the next 100 ms.
import { SCHEDULER } from "./params";
/** One scheduled click in AudioContext time. */
export type Click = { t: number; accent: boolean; countIn: boolean; sub: boolean; bpm: number };

/** Click sound. Presentation only: it does not enter any measurement. */
const SOUND = {
  durSec: { value: 0.03, source: "UNVERIFIED (sound only; NoteLearner's click length)" },
  hz: { value: { accent: 1500, beat: 1000, sub: 750 }, source: "UNVERIFIED (sound only)" },
  gain: { value: { accent: 0.5, beat: 0.35, sub: 0.18 }, source: "UNVERIFIED (sound only)" },
};

export type ClickPlayer = { stop(): void };

/** next() yields clicks in time order (null = no more). onClick runs when a click is scheduled. */
export function playClicks(ctx: AudioContext, next: () => Click | null, onClick?: (c: Click) => void): ClickPlayer {
  const nodes: OscillatorNode[] = [];
  let pending = next();
  const sound = (c: Click) => {
    const kind = c.sub ? "sub" : c.accent ? "accent" : "beat";
    const osc = ctx.createOscillator(), g = ctx.createGain(), d = SOUND.durSec.value;
    osc.frequency.value = SOUND.hz.value[kind];
    g.gain.setValueAtTime(SOUND.gain.value[kind], c.t);
    g.gain.exponentialRampToValueAtTime(0.001, c.t + d);
    osc.connect(g).connect(ctx.destination);
    osc.start(c.t);
    osc.stop(c.t + d);
    osc.onended = () => nodes.splice(nodes.indexOf(osc), 1);
    nodes.push(osc);
  };
  const tick = () => {
    const until = ctx.currentTime + SCHEDULER.scheduleAheadSec.value;
    while (pending && pending.t < until) {
      if (pending.t >= ctx.currentTime) sound(pending); // a stalled thread drops late clicks instead of bunching them
      onClick?.(pending);
      pending = next();
    }
  };
  const id = setInterval(tick, SCHEDULER.lookaheadMs.value);
  tick();
  return {
    stop() {
      clearInterval(id);
      for (const o of [...nodes]) try { o.stop(); } catch { /* already stopped */ }
      pending = null;
    },
  };
}

export const fromList = (clicks: Click[]) => {
  let i = 0;
  return () => clicks[i++] ?? null;
};

/** Endless clicks from `start` (free play metronome). */
export function endless(start: number, bpm: number, beatsPerBar = 4): () => Click {
  let n = 0;
  return () => ({ t: start + (n * 60) / bpm, accent: n++ % beatsPerBar === 0, countIn: false, sub: false, bpm });
}
