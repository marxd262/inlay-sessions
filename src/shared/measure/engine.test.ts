import { describe, expect, it, vi } from "vitest";
import { defaultShared } from "../../shell/whole";
import type { CaptureChunk } from "../audio/capture";
import type { AudioInput } from "../audio/input";
import { Engine } from "./engine";
import { openSaved } from "./ui/input-ui";

function fakeInput() {
  let listener: ((c: CaptureChunk) => void) | null = null;
  const ended: (() => void)[] = [];
  const off = vi.fn();
  const ctx = { currentTime: 2, sampleRate: 48000, addEventListener: vi.fn(), removeEventListener: vi.fn(), resume: vi.fn(async () => {}) };
  const input = {
    sampleRate: 48000, bufferSize: 2048, channels: 4, requestedChannels: 32, deviceId: "helix", deviceLabel: "Helix",
    filters: { echoCancellation: false, noiseSuppression: true }, baseLatency: null, outputLatency: null,
    ctx: ctx as unknown as AudioContext,
    read: vi.fn(),
    onChunk: vi.fn((l: (c: CaptureChunk) => void) => ((listener = l), off)),
    setChannel: vi.fn(),
    onEnded: (cb: () => void) => void ended.push(cb),
    close: vi.fn(),
  } satisfies AudioInput;
  return { input, ctx, off, emit: (c: CaptureChunk) => listener!(c), end: () => ended.forEach((cb) => cb()) };
}

describe("measuring engine on the shared input", () => {
  it("shared channel 2 captures index 1", async () => {
    const f = fakeInput();
    const open = vi.fn(async () => f.input);
    const eng = new Engine(open);
    const shared = defaultShared();
    shared.settings.input = { ...shared.settings.input, deviceId: "helix", deviceLabel: "Helix", channel: 2 };
    expect(await openSaved({ shared, save: () => true }, eng)).toBeNull();
    expect(open).toHaveBeenCalledWith({ deviceId: "helix" });
    expect(f.input.setChannel).toHaveBeenCalledWith(1);
    expect(eng.state.channel).toBe(1);
    expect(eng.state).toMatchObject({ open: true, deviceLabel: "Helix", channels: 4, sampleRate: 48000, ignoredFilters: ["noiseSuppression"] });
  });

  it("open takes a handle from the shared input, close gives it back", async () => {
    const f = fakeInput();
    const eng = new Engine(async () => f.input);
    await eng.open("helix", 0);
    expect(f.input.onChunk).toHaveBeenCalledTimes(1);
    expect(eng.ctx).toBe(f.input.ctx);
    eng.close();
    expect(f.off).toHaveBeenCalled();
    expect(f.input.close).toHaveBeenCalled();
    expect(eng.state.open).toBe(false);
    expect(eng.ctx).toBeNull();
  });

  it("peaks and silentFor come from the chunks of the chosen channel", async () => {
    const f = fakeInput();
    const eng = new Engine(async () => f.input);
    await eng.open(null, 1);
    const got: number[] = [];
    eng.onChunk((c) => got.push(c.frame));
    expect(eng.state.silentFor).toBe(Infinity);
    f.emit({ frame: 512, samples: new Float32Array(512), peaks: Float32Array.from([0, 0.5, 0, 0]) });
    expect(eng.state.peaks[1]).toBeCloseTo(0.5);
    expect(eng.state.silentFor).toBe(0);
    f.ctx.currentTime = 3;
    f.emit({ frame: 1024, samples: new Float32Array(512), peaks: Float32Array.from([0.9, 0, 0, 0]) }); // loud, but on another channel
    expect(eng.state.silentFor).toBe(1);
    expect(got).toEqual([512, 1024]);
  });

  it("a lost device closes the engine", async () => {
    const f = fakeInput();
    const eng = new Engine(async () => f.input);
    const changed = vi.fn();
    eng.onChange(changed);
    await eng.open(null, 0);
    f.end();
    expect(eng.state.open).toBe(false);
    expect(changed).toHaveBeenCalled();
  });
});
