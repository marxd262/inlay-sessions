// The click engine every tool shares: the lookahead pattern from Chris Wilson, "A Tale of Two Clocks" (a JS timer
// wakes every 25 ms and schedules on the AudioContext clock every event due in the next 100 ms), and one click voice.
// The metronome and the coaches both used exactly this; Notes' drill keeps its own clicks until tested on the guitar.

export const LOOKAHEAD_MS = 25;
export const SCHEDULE_AHEAD_SEC = 0.1;

/**
 * Calls onEvent for every event from next() whose time falls within the next aheadSec, in order, until next() gives
 * null or stop() is called. late: the event's time has already passed (the thread stalled), so a caller can skip its
 * sound instead of bunching it up.
 */
export function schedule<E extends { t: number }>(
  ctx: BaseAudioContext,
  next: () => E | null,
  onEvent: (e: E, late: boolean) => void,
  o: { lookaheadMs?: number; aheadSec?: number } = {},
): { stop(): void } {
  let pending = next();
  let stopped = false;
  const tick = () => {
    const until = ctx.currentTime + (o.aheadSec ?? SCHEDULE_AHEAD_SEC);
    while (!stopped && pending && pending.t < until) {
      onEvent(pending, pending.t < ctx.currentTime);
      pending = stopped ? null : next();
    }
  };
  const id = setInterval(tick, o.lookaheadMs ?? LOOKAHEAD_MS);
  tick();
  return {
    stop() {
      stopped = true;
      pending = null;
      clearInterval(id);
    },
  };
}

export type VoiceOpts = {
  hz: number;
  gain: number;
  /** The decay ends here. */
  durSec: number;
  type?: OscillatorType;
  /** A soft start (the metronome's 1 ms); without it the click starts at full gain (the coaches'). */
  attackSec?: number;
  /** When the oscillator stops; durSec unless given. */
  stopSec?: number;
};

/** One click at `time`. */
export function voice(ctx: BaseAudioContext, time: number, v: VoiceOpts): OscillatorNode {
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = v.type ?? "sine";
  osc.frequency.value = v.hz;
  if (v.attackSec) {
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(Math.max(v.gain, 0.0001), time + v.attackSec);
    g.gain.exponentialRampToValueAtTime(0.0001, time + v.durSec);
  } else {
    g.gain.setValueAtTime(v.gain, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + v.durSec);
  }
  osc.connect(g).connect(ctx.destination);
  osc.start(time);
  osc.stop(time + (v.stopSec ?? v.durSec));
  return osc;
}
