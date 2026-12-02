// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CaptureChunk } from "../shared/audio/capture";
import type { AudioInput } from "../shared/audio/input";
import { engine } from "../shared/measure/engine";
import { P } from "../shared/measure/params";
import { renderCalibration } from "./calibration";
import { createGuitarPage } from "./guitar-page";
import { setLocale } from "./i18n";
import { shellCtx } from "./testing/shell-ctx";

const fake = vi.hoisted(() => ({ listener: null as null | ((c: unknown) => void), ctx: { currentTime: 0 } }));
vi.mock("../shared/audio/hub", () => ({
  openShared: vi.fn(async (): Promise<AudioInput> => ({
    sampleRate: 48000, bufferSize: 2048, channels: 2, requestedChannels: 32, deviceId: "helix", deviceLabel: "Helix",
    filters: {}, baseLatency: null, outputLatency: null,
    ctx: Object.assign(fake.ctx, { sampleRate: 48000, addEventListener() {}, removeEventListener() {} }) as unknown as AudioContext,
    read() {},
    onChunk: (l) => ((fake.listener = l as (c: unknown) => void), () => (fake.listener = null)),
    setChannel() {},
    onEnded() {},
    close() {},
  })),
}));

const flush = () => new Promise((r) => setTimeout(r, 0));
const chunk = (frame: number): CaptureChunk => ({ frame, samples: new Float32Array(512).map((_, i) => 0.002 * Math.sin(i)), peaks: Float32Array.of(0.002) });

afterEach(() => {
  engine.close();
  fake.ctx.currentTime = 0;
  document.body.innerHTML = "";
});

describe("calibration on the guitar page", () => {
  it("#/gitarre shows the calibration section", () => {
    setLocale("de", "en");
    const root = document.createElement("div");
    const leave = createGuitarPage({ listInputs: async () => [], raf: () => 0, caf: () => {} })(root, shellCtx());
    expect(root.querySelector("[data-calib] h2")?.textContent).toBe("Messung und Kalibrierung");
    leave?.();
  });

  it("measuring the noise floor stores floorRms and saves", async () => {
    const ctx = shellCtx();
    const el = document.createElement("div");
    renderCalibration(el, ctx);
    el.querySelector<HTMLButtonElement>("[data-floor]")!.click();
    await flush();
    expect(fake.listener).not.toBeNull();
    for (let i = 0; i < 20; i++) fake.listener!(chunk(i * 512));
    expect(ctx.whole.shared.settings.calibration.floorRms).toBeNull(); // still measuring
    fake.ctx.currentTime = P.noiseFloorSec.value + 0.1;
    fake.listener!(chunk(20 * 512));
    const floor = ctx.whole.shared.settings.calibration.floorRms;
    expect(floor).toBeGreaterThanOrEqual(P.floorMinRms.value);
    expect(ctx.save).toHaveBeenCalled();
  });

  it("measuring follows a channel changed on the guitar page meanwhile, and leaving gives the input back", async () => {
    const ctx = shellCtx();
    const el = document.createElement("div");
    const leave = renderCalibration(el, ctx);
    el.querySelector<HTMLButtonElement>("[data-floor]")!.click();
    await flush();
    expect(engine.state.channel).toBe(0);
    ctx.whole.shared.settings.input.channel = 2;
    el.querySelector<HTMLButtonElement>("[data-floor]")!.click();
    await flush();
    expect(engine.state.channel).toBe(1);
    leave();
    expect(engine.state.open).toBe(false);
  });

  it("A4 = 442 is stored; out of range is not", () => {
    const ctx = shellCtx();
    const el = document.createElement("div");
    renderCalibration(el, ctx);
    const a4 = el.querySelector<HTMLInputElement>("[data-a4]")!;
    a4.value = "442";
    a4.dispatchEvent(new Event("change"));
    expect(ctx.whole.shared.settings.calibration.a4).toBe(442);
    expect(ctx.save).toHaveBeenCalledTimes(1);
    a4.value = "460";
    a4.dispatchEvent(new Event("change"));
    expect(ctx.whole.shared.settings.calibration.a4).toBe(442);
  });

  it("click bleed shows only with a microphone", () => {
    const ctx = shellCtx();
    const el = document.createElement("div");
    renderCalibration(el, ctx);
    const rows = () => [...el.querySelectorAll<HTMLElement>("[data-bleed-row]")];
    expect(rows().length).toBeGreaterThan(0);
    expect(rows().every((r) => r.hidden)).toBe(true);
    const type = el.querySelector<HTMLSelectElement>("[data-type]")!;
    type.value = "mic";
    type.dispatchEvent(new Event("change"));
    expect(ctx.whole.shared.settings.calibration.inputType).toBe("mic");
    expect(rows().every((r) => !r.hidden)).toBe(true);
  });
});
