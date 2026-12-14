import { afterEach, describe, expect, it, vi } from "vitest";
import { createCapture } from "./capture";

class FakePort {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  sent: unknown[] = [];
  postMessage(m: unknown) { this.sent.push(m); }
}
class FakeWorkletNode {
  static made: FakeWorkletNode[] = [];
  port = new FakePort();
  connect = vi.fn();
  disconnect = vi.fn();
  constructor(public ctx: unknown, public name: string, public opts: { channelCount: number }) { FakeWorkletNode.made.push(this); }
}
function fakeCtx(withWorklet: boolean) {
  const sp = { onaudioprocess: null as null | ((e: unknown) => void), connect: vi.fn(), disconnect: vi.fn() };
  const ctx = {
    sampleRate: 48000,
    currentTime: 1,
    destination: {},
    audioWorklet: withWorklet ? { addModule: vi.fn(async () => {}) } : undefined,
    createGain: () => ({ gain: { value: 1 }, connect: vi.fn() }),
    createScriptProcessor: vi.fn(() => sp),
  };
  return { ctx: ctx as unknown as AudioContext, sp };
}
const source = { connect: vi.fn(), disconnect: vi.fn() } as unknown as AudioNode;
const flush = () => new Promise((r) => setTimeout(r, 0));

afterEach(() => {
  FakeWorkletNode.made = [];
  vi.unstubAllGlobals();
});

describe("capture", () => {
  it("builds nothing until someone listens", () => {
    vi.stubGlobal("AudioWorkletNode", FakeWorkletNode);
    const { ctx } = fakeCtx(true);
    createCapture(ctx, source, 2);
    expect(ctx.audioWorklet!.addModule).not.toHaveBeenCalled();
    expect(FakeWorkletNode.made).toHaveLength(0);
  });

  it("with a listener: chunks of the chosen channel, and the channel can change", async () => {
    vi.stubGlobal("AudioWorkletNode", FakeWorkletNode);
    const { ctx } = fakeCtx(true);
    const cap = createCapture(ctx, source, 4);
    cap.setChannel(1);
    const got: number[] = [];
    cap.onChunk((c) => got.push(c.frame));
    await flush();
    const url = (ctx.audioWorklet!.addModule as ReturnType<typeof vi.fn>).mock.calls[0][0] as string;
    expect(url).toMatch(/^data:text\/javascript,/); // Edge refuses a blob: module on a page opened from disk
    expect(decodeURIComponent(url)).toContain('registerProcessor("inlay-capture", Capture)');
    const node = FakeWorkletNode.made[0];
    expect(node.opts.channelCount).toBe(4);
    expect(node.port.sent).toContainEqual({ ch: 1 });
    node.port.onmessage!({ data: { frame: 512, samples: new Float32Array(512), peaks: new Float32Array(4) } });
    expect(got).toEqual([512]);
    cap.setChannel(3);
    expect(node.port.sent.at(-1)).toEqual({ ch: 3 });
    expect(cap.usesWorklet).toBe(true);
  });

  it("a worklet that fails to load falls back to the script processor instead of staying silent", async () => {
    vi.stubGlobal("AudioWorkletNode", FakeWorkletNode);
    const { ctx, sp } = fakeCtx(true);
    (ctx.audioWorklet!.addModule as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("blocked"));
    const cap = createCapture(ctx, source, 2);
    const got: number[] = [];
    cap.onChunk((c) => got.push(c.samples.length));
    await flush();
    expect(sp.onaudioprocess).not.toBeNull();
    sp.onaudioprocess!({ inputBuffer: { getChannelData: () => new Float32Array(4) } });
    expect(got).toEqual([4]);
    expect(cap.usesWorklet).toBe(false);
  });

  it("without worklets the script processor delivers the chosen channel", () => {
    const { ctx, sp } = fakeCtx(false);
    const cap = createCapture(ctx, source, 2);
    cap.setChannel(1);
    const got: Float32Array[] = [];
    cap.onChunk((c) => got.push(c.samples));
    const chans = [new Float32Array(4).fill(0.1), new Float32Array(4).fill(0.5)];
    sp.onaudioprocess!({ inputBuffer: { getChannelData: (c: number) => chans[c] } });
    expect(got[0][0]).toBeCloseTo(0.5);
    expect(cap.usesWorklet).toBe(false);
  });
});
