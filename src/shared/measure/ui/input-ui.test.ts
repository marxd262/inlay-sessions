// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AudioInput, InputError } from "../../audio/input";
import { defaultShared } from "../../../shell/whole";
import { setLocale } from "../../../shell/i18n";
import { engine } from "../engine";
import { inputRow } from "./input-ui";

const fake = vi.hoisted(() => ({
  ended: [] as (() => void)[],
  stateListeners: [] as (() => void)[],
  ctx: { currentTime: 0, sampleRate: 48000, state: "running" as string, resume: vi.fn(async () => {}) },
}));
const openShared = vi.hoisted(() => vi.fn());
vi.mock("../../audio/hub", () => ({ openShared }));

const input = (): AudioInput => ({
  sampleRate: 48000, bufferSize: 2048, channels: 2, requestedChannels: 32, deviceId: "helix", deviceLabel: "Helix",
  filters: {}, baseLatency: null, outputLatency: null,
  ctx: Object.assign(fake.ctx, {
    addEventListener: (_: string, l: () => void) => fake.stateListeners.push(l),
    removeEventListener: () => {},
  }) as unknown as AudioContext,
  read() {},
  onChunk: () => () => {},
  setChannel() {},
  onEnded: (cb) => void fake.ended.push(cb),
  close() {},
});
const flush = () => new Promise((r) => setTimeout(r, 0));
const ctx = (floorRms: number | null = 0.003) => {
  const shared = defaultShared();
  shared.settings.calibration.floorRms = floorRms;
  shared.settings.input.deviceId = "helix";
  return { shared, save: vi.fn(() => true) };
};

beforeEach(() => {
  setLocale("de", "en");
  openShared.mockReset().mockImplementation(async () => input());
  fake.ended = [];
  fake.stateListeners = [];
  fake.ctx.state = "running";
  fake.ctx.resume.mockClear();
});
afterEach(() => engine.close());

describe("the measuring input row", () => {
  it("a set-up guitar starts on its own, no click", async () => {
    const el = document.createElement("div"), ready = vi.fn();
    const row = inputRow(el, ctx(), ready);
    await flush();
    expect(openShared).toHaveBeenCalledTimes(1);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(el.querySelector("[data-fill]")).not.toBeNull();
    expect(el.querySelector("[data-open]")).toBeNull();
    row.destroy();
  });

  it("names the heard note only where the page asks for it, never with cents or a scale", async () => {
    const frame = { t: 0, hz: 111, hzF: 111, clarity: 1, rms: 0.2 } as unknown as Parameters<ReturnType<typeof inputRow>["pitch"]>[0];
    for (const heard of [false, true]) {
      const el = document.createElement("div");
      const row = inputRow(el, ctx(), () => {}, heard);
      await flush();
      expect(el.querySelector("[data-heard]")?.textContent).toBe(heard ? "–" : undefined);
      row.pitch(frame);
      expect(el.querySelector("[data-heard]")?.textContent).toBe(heard ? "A2" : undefined);
      expect(el.querySelector(".tuner-scale, [data-cents], [data-note]")).toBeNull(); // the page's own big note is [data-note]
      row.destroy();
    }
  });

  it("without a set-up guitar it links to #/gitarre and opens nothing", async () => {
    const el = document.createElement("div");
    const row = inputRow(el, ctx(null), () => {});
    await flush();
    expect(openShared).not.toHaveBeenCalled();
    expect(el.querySelector('a[href="#/gitarre"]')).not.toBeNull();
    row.destroy();
  });

  it("a lost device says so and waits for a click instead of switching to another input", async () => {
    const el = document.createElement("div");
    const row = inputRow(el, ctx(), () => {});
    await flush();
    for (const cb of fake.ended) cb();
    await flush();
    expect(el.textContent).toContain("Gerät getrennt");
    expect(el.querySelector("[data-open]")).not.toBeNull();
    expect(openShared).toHaveBeenCalledTimes(1);
    el.querySelector<HTMLButtonElement>("[data-open]")!.click();
    await flush();
    expect(openShared).toHaveBeenCalledTimes(2);
    row.destroy();
  });

  it("audio the browser holds back offers the start button; a click resumes it", async () => {
    fake.ctx.state = "suspended";
    const el = document.createElement("div");
    const row = inputRow(el, ctx(), () => {});
    await flush();
    const btn = el.querySelector<HTMLButtonElement>("[data-resume]");
    expect(btn).not.toBeNull();
    btn!.click();
    expect(fake.ctx.resume).toHaveBeenCalled();
    fake.ctx.state = "running";
    for (const l of fake.stateListeners) l();
    expect(el.querySelector("[data-resume]")).toBeNull();
    row.destroy();
  });

  it("the automatic start never switches to another input when the saved one is missing", async () => {
    openShared.mockImplementation(async ({ deviceId }: { deviceId: string | null }) => {
      if (deviceId === "helix") throw new InputError("notFound", "gone");
      return { ...input(), deviceId: "laptop", deviceLabel: "Laptop" };
    });
    const c = ctx();
    const el = document.createElement("div");
    const row = inputRow(el, c, () => {});
    await flush();
    expect(openShared).toHaveBeenCalledTimes(1);
    expect(engine.state.open).toBe(false);
    expect(el.querySelector("[data-open]")).not.toBeNull();
    expect(el.querySelector("[data-err]")!.textContent).not.toBe("");
    expect(c.shared.settings.input.deviceId).toBe("helix");
    row.destroy();
  });

  it("a click may fall back to the default input: it says so and keeps the saved device", async () => {
    openShared.mockImplementation(async ({ deviceId }: { deviceId: string | null }) => {
      if (deviceId === "helix") throw new InputError("notFound", "gone");
      return { ...input(), deviceId: "laptop", deviceLabel: "Laptop" };
    });
    const c = ctx();
    c.shared.settings.input.deviceLabel = "Helix";
    const el = document.createElement("div");
    const row = inputRow(el, c, () => {});
    await flush();
    el.querySelector<HTMLButtonElement>("[data-open]")!.click();
    await flush();
    expect(engine.state.open).toBe(true);
    expect(el.textContent).toContain("Helix"); // "the saved device Helix is missing …"
    expect(c.shared.settings.input).toMatchObject({ deviceId: "helix", deviceLabel: "Helix" });
    expect(c.save).not.toHaveBeenCalled();
    row.destroy();
  });

  it("leaving while the input still opens closes it again and saves nothing", async () => {
    let release!: (i: AudioInput) => void;
    const closed = vi.fn();
    openShared.mockImplementation(({ deviceId }: { deviceId: string | null }) => {
      if (deviceId === "helix") return Promise.reject(new InputError("notFound", "gone"));
      return new Promise<AudioInput>((r) => (release = (i) => r({ ...i, close: closed })));
    });
    const c = ctx();
    c.shared.settings.input.deviceLabel = "Helix";
    const el = document.createElement("div");
    const row = inputRow(el, c, () => {});
    await flush();
    el.querySelector<HTMLButtonElement>("[data-open]")!.click();
    await flush();
    row.destroy();
    engine.close(); // what the page does on leaving
    release({ ...input(), deviceId: "laptop", deviceLabel: "Helix" });
    await flush();
    await flush();
    expect(engine.state.open).toBe(false);
    expect(closed).toHaveBeenCalled();
    expect(openShared).toHaveBeenCalledTimes(3); // automatic try, then the click: saved, default; nothing after leaving
    expect(c.save).not.toHaveBeenCalled();
  });
});
