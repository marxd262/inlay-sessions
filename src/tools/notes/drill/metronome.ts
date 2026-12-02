import { schedule, voice } from "../../../shared/clicks/engine";

export const SCHEDULE_AHEAD_S = 1.5; // background tabs throttle timers to ~1/s; plan far enough ahead
export const TICK_MS = 25;
const START_DELAY_S = 0.1;
const CLICK_S = 0.03;

type Scheduled = { beat: number; time: number; osc: OscillatorNode; timer: ReturnType<typeof setTimeout> };

/** The drill's beat: planned on the shared click engine far ahead (background tabs), re-planned from a beat on a new tempo. */
export class Metronome {
  private scheduler: { stop(): void } | null = null;
  private scheduled: Scheduled[] = [];
  private nextBeat = 0;
  private nextTime = 0;
  private spb = 1;
  private onSchedule: (beat: number, when: number) => { accent: boolean } = () => ({ accent: false });
  private onPlay: (beat: number) => void = () => {};

  constructor(private ctx: AudioContext) {}

  start(bpm: number, onSchedule: (beat: number, when: number) => { accent: boolean }, onPlay: (beat: number) => void = () => {}): void {
    this.stop();
    this.spb = 60 / bpm;
    this.onSchedule = onSchedule;
    this.onPlay = onPlay;
    this.nextBeat = 0;
    this.nextTime = this.ctx.currentTime + START_DELAY_S;
    this.run();
  }

  setBpm(bpm: number): void {
    this.spb = 60 / bpm;
    if (this.scheduler) this.resync(this.nextUnplayedBeat());
  }

  /** First beat that has not sounded yet. */
  nextUnplayedBeat(): number {
    return this.scheduled.find((s) => s.time > this.ctx.currentTime)?.beat ?? this.nextBeat;
  }

  resync(fromBeat: number): void {
    const first = this.scheduled.find((s) => s.beat === fromBeat);
    if (first) this.nextTime = first.time;
    this.cancel((s) => s.beat >= fromBeat);
    this.nextBeat = fromBeat;
    if (this.scheduler) this.run();
  }

  stop(): void {
    this.scheduler?.stop();
    this.scheduler = null;
    this.cancel(() => true);
  }

  private cancel(pred: (s: Scheduled) => boolean): void {
    for (const s of this.scheduled.filter(pred)) {
      s.osc.stop();
      clearTimeout(s.timer);
    }
    this.scheduled = this.scheduled.filter((s) => !pred(s));
  }

  /** (Re)starts planning at nextBeat/nextTime. */
  private run(): void {
    this.scheduler?.stop();
    this.scheduler = schedule(this.ctx, () => ({ t: this.nextTime }), (e, late) => this.beat(e.t, late), { lookaheadMs: TICK_MS, aheadSec: SCHEDULE_AHEAD_S });
  }

  private beat(time: number, late: boolean): void {
    const beat = this.nextBeat++;
    this.nextTime = time + this.spb;
    this.scheduled = this.scheduled.filter((s) => s.time > this.ctx.currentTime - 1);
    // the thread stalled: a beat whose time has passed keeps its number but is skipped, not played with the others at once
    if (late) return;
    const { accent } = this.onSchedule(beat, time);
    const osc = voice(this.ctx, time, { hz: accent ? 1500 : 1000, gain: accent ? 0.9 : 0.6, durSec: CLICK_S });
    const timer = setTimeout(() => this.onPlay(beat), Math.max(0, (time - this.ctx.currentTime) * 1000));
    this.scheduled.push({ beat, time, osc, timer });
  }
}
