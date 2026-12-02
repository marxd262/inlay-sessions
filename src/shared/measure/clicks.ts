// The coaches' clicks on the shared click engine (shared/clicks/engine.ts): its lookahead scheduler and voice.
import { schedule, voice } from "../clicks/engine";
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
  const s = schedule(
    ctx,
    next,
    (c, late) => {
      if (!late) {
        // a stalled thread drops late clicks instead of bunching them
        const kind = c.sub ? "sub" : c.accent ? "accent" : "beat";
        const osc = voice(ctx, c.t, { hz: SOUND.hz.value[kind], gain: SOUND.gain.value[kind], durSec: SOUND.durSec.value });
        osc.onended = () => nodes.splice(nodes.indexOf(osc), 1);
        nodes.push(osc);
      }
      onClick?.(c);
    },
    { lookaheadMs: SCHEDULER.lookaheadMs.value, aheadSec: SCHEDULER.scheduleAheadSec.value },
  );
  return {
    stop() {
      s.stop();
      for (const o of [...nodes]) try { o.stop(); } catch { /* already stopped */ }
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
