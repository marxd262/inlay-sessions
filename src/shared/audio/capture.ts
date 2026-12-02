// Gapless capture of one channel for the measuring layer: an AudioWorklet (from a Blob URL, so it works over file://)
// that only records, with each chunk's AudioContext frame index. Built on the first listener only, so an input that
// nobody records from behaves exactly as before. From the Vibrato Coach's engine.

export type CaptureChunk = { samples: Float32Array; frame: number; peaks: Float32Array };
export type Capture = {
  onChunk(l: (c: CaptureChunk) => void): () => void;
  /** Which channel is recorded (0-based). */
  setChannel(channel0: number): void;
  readonly usesWorklet: boolean;
  close(): void;
};

const CHUNK = 512; // samples per message: 4 render quanta of 128, ≈ 11 ms at 48 kHz

const WORKLET = `
class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.ch = 0; this.buf = new Float32Array(${CHUNK}); this.n = 0; this.start = 0; this.peaks = new Float32Array(1);
    this.port.onmessage = (e) => { this.ch = e.data.ch; }; }
  flush() {
    this.port.postMessage({ frame: this.start, samples: this.buf.subarray(0, this.n), peaks: this.peaks });
    this.buf = new Float32Array(${CHUNK}); this.n = 0; this.peaks = new Float32Array(this.peaks.length);
  }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    if (this.peaks.length !== inp.length) this.peaks = new Float32Array(inp.length);
    const src = inp[Math.min(this.ch, inp.length - 1)];
    if (this.n + src.length > this.buf.length) this.flush();
    if (this.n === 0) this.start = currentFrame;
    this.buf.set(src, this.n); this.n += src.length;
    for (let c = 0; c < inp.length; c++) { const x = inp[c]; let p = this.peaks[c]; for (let i = 0; i < x.length; i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > p) p = a; } this.peaks[c] = p; }
    if (this.n >= this.buf.length) this.flush();
    return true;
  }
}
registerProcessor("inlay-capture", Capture);`;

export function createCapture(ctx: AudioContext, source: AudioNode, channels: number): Capture {
  const listeners = new Set<(c: CaptureChunk) => void>();
  let channel = 0;
  let node: AudioNode | null = null;
  let worklet: AudioWorkletNode | null = null;
  let building = false;
  let closed = false;
  const emit = (c: CaptureChunk) => {
    for (const l of listeners) l(c);
  };

  async function build() {
    building = true;
    const sink = ctx.createGain();
    sink.gain.value = 0; // the graph must reach the destination to be processed; the guitar stays silent
    sink.connect(ctx.destination);
    if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
      try {
        await ctx.audioWorklet.addModule(url);
        const w = new AudioWorkletNode(ctx, "inlay-capture", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: channels, channelCountMode: "explicit", channelInterpretation: "discrete" });
        w.port.onmessage = (e) => emit(e.data as CaptureChunk);
        w.port.postMessage({ ch: channel });
        worklet = w;
        node = w;
      } catch {
        // a blocked or broken worklet: record with the script processor instead of delivering nothing
      } finally {
        URL.revokeObjectURL(url);
      }
      if (closed) return;
    }
    if (!node) {
      // fallback where worklets are missing or failed; timing is anchored at the first callback
      const sp = ctx.createScriptProcessor(1024, channels, 1);
      let frame = -1;
      sp.onaudioprocess = (e) => {
        if (frame < 0) frame = Math.round(ctx.currentTime * ctx.sampleRate);
        const peaks = new Float32Array(channels);
        for (let c = 0; c < channels; c++) {
          const x = e.inputBuffer.getChannelData(c);
          for (let i = 0; i < x.length; i++) peaks[c] = Math.max(peaks[c], Math.abs(x[i]));
        }
        const samples = Float32Array.from(e.inputBuffer.getChannelData(Math.min(channel, channels - 1)));
        emit({ frame, samples, peaks });
        frame += samples.length;
      };
      node = sp;
    }
    source.connect(node);
    node.connect(sink);
  }

  return {
    onChunk(l) {
      listeners.add(l);
      if (!building) void build().catch(() => {});
      return () => listeners.delete(l);
    },
    setChannel(ch) {
      channel = Math.max(0, Math.min(ch, channels - 1));
      worklet?.port.postMessage({ ch: channel });
    },
    get usesWorklet() {
      return worklet !== null;
    },
    close() {
      closed = true;
      listeners.clear();
      node?.disconnect();
    },
  };
}
