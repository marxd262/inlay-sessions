// The measuring layer's view of the guitar input: the Vibrato Coach's engine interface, on a handle of the shared
// input (shared/audio/hub). The device stays open across pages and tools; this only subscribes to its chunks.
import type { CaptureChunk } from "../audio/capture";
import { openShared } from "../audio/hub";
import { type AudioInput, listInputs } from "../audio/input";

export { InputError } from "../audio/input";
export type Chunk = { samples: Float32Array; frame: number };
export type FilterKey = "echoCancellation" | "noiseSuppression" | "autoGainControl";

type Listener = (c: Chunk) => void;
type Opener = (o: { deviceId: string | null }) => Promise<AudioInput>;

export type EngineState = {
  open: boolean;
  deviceId: string | null;
  deviceLabel: string;
  channels: number;
  /** The recorded channel, 0-based. */
  channel: number;
  sampleRate: number;
  ignoredFilters: FilterKey[];
  /** Peak per channel of the last chunk (linear). */
  peaks: Float32Array;
  /** Seconds since any signal above −80 dBFS on the chosen channel; Infinity before the first. */
  silentFor: number;
  /** The device went away (cable, driver): pages wait for the user instead of opening another input. */
  lost: boolean;
};

const FILTERS: FilterKey[] = ["echoCancellation", "noiseSuppression", "autoGainControl"];

export class Engine {
  private input: AudioInput | null = null;
  private offChunk: (() => void) | null = null;
  private listeners = new Set<Listener>();
  private changeListeners = new Set<() => void>();
  private lastSignal = -Infinity;
  private generation = 0; // bumped by every open and close: an open that finishes late gives its handle back
  private changed = () => {
    for (const l of this.changeListeners) l();
  };
  state: EngineState = { open: false, deviceId: null, deviceLabel: "", channels: 0, channel: 0, sampleRate: 0, ignoredFilters: [], peaks: new Float32Array(0), silentFor: Infinity, lost: false };

  constructor(private openInput: Opener = openShared) {}

  get ctx(): AudioContext | null {
    return this.input?.ctx ?? null;
  }

  onChunk(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  onChange(l: () => void): () => void {
    this.changeListeners.add(l);
    return () => this.changeListeners.delete(l);
  }

  static listInputs = listInputs;

  /** Call from a user gesture (iOS Safari starts audio only then). Errors are InputError. */
  async open(deviceId: string | null, channel0: number): Promise<void> {
    this.close();
    const mine = ++this.generation;
    const inp = await this.openInput({ deviceId });
    if (mine !== this.generation) return inp.close(); // closed or opened again meanwhile
    const channel = channel0 >= 0 && channel0 < inp.channels ? channel0 : 0; // a channel the device lacks: the first, as in Notes
    this.input = inp;
    inp.setChannel(channel);
    this.offChunk = inp.onChunk((d) => this.receive(d));
    inp.onEnded(() => {
      if (this.input === inp) this.close(true);
    });
    inp.ctx.addEventListener("statechange", this.changed);
    this.lastSignal = -Infinity;
    Object.assign(this.state, {
      open: true, deviceId: inp.deviceId, deviceLabel: inp.deviceLabel, channels: inp.channels, channel, sampleRate: inp.sampleRate,
      ignoredFilters: FILTERS.filter((k) => inp.filters[k] === true), peaks: new Float32Array(inp.channels), silentFor: Infinity, lost: false,
    });
    this.changed();
  }

  setChannel(channel0: number) {
    this.state.channel = channel0;
    this.input?.setChannel(channel0);
    this.changed();
  }

  private receive(d: CaptureChunk) {
    const ctx = this.ctx;
    this.state.peaks = d.peaks;
    if (ctx && (d.peaks[this.state.channel] ?? 0) > 1e-4) this.lastSignal = ctx.currentTime;
    this.state.silentFor = ctx ? ctx.currentTime - this.lastSignal : Infinity;
    for (const l of this.listeners) l({ samples: d.samples, frame: d.frame });
  }

  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  async resume() {
    await this.ctx?.resume();
    this.changed();
  }

  /** Gives the handle back; the shared input closes the device once no page holds it. */
  close(lost = false) {
    this.generation++;
    this.state.lost = lost;
    const inp = this.input;
    if (!inp) return;
    this.input = null;
    this.offChunk?.();
    this.offChunk = null;
    inp.ctx.removeEventListener("statechange", this.changed);
    inp.close();
    this.state.open = false;
    this.changed();
  }
}

export const engine = new Engine();
