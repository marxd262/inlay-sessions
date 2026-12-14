// @vitest-environment happy-dom
// While the tuner is open (ToolCtx.onHold) the measuring pages count nothing and click nothing.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureChunk } from "../audio/capture";
import type { AudioInput } from "../audio/input";
import { note } from "./cases";
import { engine } from "./engine";
import { createFrameAnalyzer, type Frame, measureFloor } from "./tracker";
import { openSaved } from "./ui/input-ui";
import { defaultShared } from "../../shell/whole";
import { bendsTool } from "../../tools/bends/tool";
import { measurePage } from "../../tools/bends/ui/measure";
import type { VibratoState } from "../../tools/vibrato/data";
import { vibratoTool } from "../../tools/vibrato/tool";
import { exercisePage, ORDER } from "../../tools/vibrato/ui/exercises";
import { freePage } from "../../tools/vibrato/ui/free";

const fake = vi.hoisted(() => ({ listener: null as null | ((c: unknown) => void), started: 0, ctx: { currentTime: 0 } }));
vi.mock("../audio/hub", () => ({
  openShared: vi.fn(async (): Promise<AudioInput> => ({
    sampleRate: 48000, bufferSize: 2048, channels: 1, requestedChannels: 32, deviceId: "helix", deviceLabel: "Helix",
    filters: {}, baseLatency: null, outputLatency: null,
    ctx: Object.assign(fake.ctx, {
      sampleRate: 48000, state: "running", destination: {}, resume: async () => {}, addEventListener() {}, removeEventListener() {},
      createOscillator: () => ({ type: "", frequency: { value: 0 }, connect: (n: unknown) => n, start: () => void fake.started++, stop() {} }),
      createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }),
    }) as unknown as AudioContext,
    read() {}, onChunk: (l) => ((fake.listener = l as (c: unknown) => void), () => (fake.listener = null)), setChannel() {}, onEnded() {}, close() {},
  })),
}));

const SR = 48000;
const A = note({ sr: SR, cents: () => 0, len: 1 });
let at = 0;
function feed(sig: Float32Array) {
  for (let i = 0; i + 512 <= sig.length; i += 512, at += 512) {
    fake.ctx.currentTime = at / SR;
    let peak = 0;
    for (const v of sig.subarray(i, i + 512)) peak = Math.max(peak, Math.abs(v));
    fake.listener?.({ frame: at, samples: sig.slice(i, i + 512), peaks: Float32Array.of(peak) } satisfies CaptureChunk);
  }
}
const quiet = () => feed(A.floorSig.slice(0, SR / 2));
function shared() {
  const s = defaultShared(), fr: Frame[] = [];
  createFrameAnalyzer({ sampleRate: SR }).push(A.floorSig, 0, (f) => fr.push(f));
  s.settings.calibration.floorRms = measureFloor(fr);
  return s;
}
/** Mounts a page as boot does; hold() is what the tuner sends. */
async function mount<S>(page: (root: HTMLElement, app: never, arg?: string) => (() => void) | void, state: S, arg?: string) {
  let hold: (on: boolean) => void = () => {};
  const app = { state, shared: shared(), save: vi.fn(() => true), ping: vi.fn(), pauseTracking: vi.fn(), onHold: (cb: (on: boolean) => void) => void (hold = cb) };
  await openSaved(app);
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  leave = page(root, app as never, arg);
  app.save.mockClear(); // opening stores the device
  return { root, app, hold: (on: boolean) => hold(on), takes: () => app.ping.mock.calls.length /* each page reports a note it measured once */ };
}
let leave: (() => void) | void;
beforeEach(() => {
  at = 0;
  fake.started = 0;
});
afterEach(() => {
  leave?.();
  leave = undefined;
  engine.close();
  vi.useRealTimers();
});

describe.each([
  ["Vibrato free play", freePage, () => vibratoTool.data.defaults()],
  ["Bend Coach", measurePage, () => bendsTool.data.defaults()],
] as const)("%s while the tuner is open", (_, page, state) => {
  it("names the sounding note big, above the curve", async () => {
    const m = await mount(page as never, state());
    feed(A.signal.slice(0, Math.floor(A.signal.length / 2 / 512) * 512));
    await new Promise((r) => requestAnimationFrame(r));
    await new Promise((r) => requestAnimationFrame(r));
    expect(m.root.querySelector(".stage .note-big")!.textContent).toMatch(/^[A-G]♯?\d$/);
  });
  it("measures nothing, and goes on by itself afterwards", async () => {
    const m = await mount(page as never, state());
    feed(A.signal);
    quiet();
    expect(m.takes()).toBe(1);
    m.hold(true);
    expect(m.app.pauseTracking).toHaveBeenCalled();
    feed(A.signal);
    quiet();
    expect(m.takes()).toBe(1);
    m.hold(false);
    quiet();
    feed(A.signal);
    quiet();
    expect(m.takes()).toBe(2);
  });
  it("the note sounding when the tuner opens is no take", async () => {
    const m = await mount(page as never, state());
    feed(A.signal.slice(0, Math.floor(A.signal.length / 2 / 512) * 512));
    m.hold(true);
    expect(m.takes()).toBe(0);
  });
  it("the string still ringing from tuning is no take", async () => {
    const m = await mount(page as never, state());
    m.hold(true);
    const half = Math.floor(A.signal.length / 2 / 512) * 512;
    feed(A.signal.slice(0, half));
    m.hold(false);
    feed(A.signal.slice(half)); // still sounding
    quiet();
    expect(m.takes()).toBe(0);
    feed(A.signal);
    quiet();
    expect(m.takes()).toBe(1);
  });
  it("the input opening again meanwhile does not start it", async () => {
    const m = await mount(page as never, state());
    m.hold(true);
    engine.close(true); // the device went; the row offers to start again
    m.root.querySelector<HTMLElement>("[data-input] [data-open]")!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(engine.state.open).toBe(true);
    feed(A.signal);
    quiet();
    expect(m.takes()).toBe(0);
  });
});

it("free play: its click falls silent and comes back", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const m = await mount(freePage as never, vibratoTool.data.defaults());
  const clicks = () => {
    fake.started = 0;
    for (let i = 0; i < 100; i++) {
      fake.ctx.currentTime += 0.03;
      vi.advanceTimersByTime(30);
    }
    return fake.started;
  };
  m.root.querySelector<HTMLElement>("[data-metro]")!.click();
  expect(clicks()).toBeGreaterThan(1);
  m.hold(true);
  expect(clicks()).toBe(0);
  m.hold(false);
  expect(clicks()).toBeGreaterThan(1);
  m.root.querySelector<HTMLElement>("[data-metro]")!.click();
  m.hold(true);
  m.hold(false);
  expect(clicks()).toBe(0); // it was off
});

it("an exercise: the running attempt is dropped and not stored", async () => {
  const m = await mount(exercisePage as never, vibratoTool.data.defaults() as VibratoState, ORDER[0]);
  const go = m.root.querySelector<HTMLElement>("[data-go]")!;
  const idle = go.textContent;
  m.hold(true);
  m.hold(false);
  expect(go.textContent).toBe(idle); // nothing ran
  go.click();
  await new Promise((r) => setTimeout(r, 0));
  expect(go.textContent).not.toBe(idle);
  feed(A.signal);
  m.hold(true);
  expect(go.textContent).toBe(idle);
  fake.ctx.currentTime += 600; // far past the end of the plan
  await new Promise((r) => setTimeout(r, 250));
  expect((m.app.state as VibratoState).attempts).toHaveLength(0);
  expect(m.app.save).not.toHaveBeenCalled();
});
