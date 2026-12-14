// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AudioInput, InputError, type InputErrorKind } from "../shared/audio/input";
import { tone } from "../shared/audio/test-signals";
import { type BarTool, createBar } from "./bar";
import { createTuner } from "./tuner";
import { defaultShared } from "./whole";

const flush = () => new Promise((r) => setTimeout(r, 0));
const hz = (midi: number, cents: number) => 440 * 2 ** ((midi - 69 + cents / 100) / 12);
const A2 = 45;
const quiet = new Float32Array(2048);
let signal = quiet;
let frames: ((t: number) => void)[] = [];
let clock = 0;
const tick = (n = 1) => {
  for (let i = 0; i < n; i++) frames.shift()?.((clock += 16));
};

function fakeInput(o: { channels?: number; on?: number; id?: string; label?: string } = {}) {
  let ended: (() => void) | undefined;
  const inp: AudioInput & { end(): void } = {
    sampleRate: 48000, bufferSize: 2048, channels: o.channels ?? 1, requestedChannels: 32, deviceId: o.id ?? "helix", deviceLabel: o.label ?? "Line 6 Helix",
    filters: {}, baseLatency: null, outputLatency: null, ctx: {} as AudioContext, onChunk: () => () => {}, setChannel: () => {},
    read: (c, out) => out.set(c === (o.on ?? 0) ? signal : quiet),
    onEnded: (cb) => (ended = cb), close: vi.fn(), end: () => ended?.(),
  };
  return inp;
}

let bar: ReturnType<typeof createBar> | undefined;
const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const toggle = () => $('[data-slot="tuner"] [data-open]').click();
const state = () => $(".tn").dataset.state;
const offset = () => parseFloat(/(-?[\d.]+)px/.exec($("[data-strobe] i").style.backgroundPositionX)![1]);

function mount(openInput: (o: { deviceId: string | null }) => Promise<AudioInput>, patch: (s: ReturnType<typeof defaultShared>) => void = () => {}) {
  const shared = defaultShared();
  patch(shared);
  const hold = vi.fn(), open = vi.fn(openInput);
  const lead: BarTool = { id: "lead", name: "Zeit", icon: "", value: () => "", running: () => false, panel: () => ({}) };
  bar = createBar({
    label: "Werkzeuge", collapse: "", expand: "", lead: { tool: lead, word: "", rest: () => "" },
    tools: [createTuner({ shared: () => shared, hold, deps: { openInput: open, listInputs: async () => [], raf: (cb) => frames.push(cb), caf: () => (frames = []) } })],
    collapsed: () => false, setCollapsed: () => {},
  });
  bar.update(0);
  return { shared, hold, open };
}

beforeEach(() => {
  document.body.replaceChildren();
  frames = [];
  signal = quiet;
  clock = 0;
});
afterEach(() => {
  bar?.destroy();
  bar = undefined;
});

describe("tuner", () => {
  it("opens the input with the panel and gives it back with it; the page is held meanwhile", async () => {
    const inp = fakeInput(), { hold, open } = mount(async () => inp);
    expect(open).not.toHaveBeenCalled();
    toggle();
    expect(hold.mock.calls).toEqual([[true]]);
    expect(state()).toBe("wait");
    await flush();
    expect(state()).toBe("idle");
    expect(frames).toHaveLength(1);
    toggle();
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(hold.mock.calls).toEqual([[true], [false]]);
  });
  it("closed while the browser still asks: the input does not stay open", async () => {
    const inp = fakeInput();
    let grant!: (i: AudioInput) => void;
    const { hold } = mount(() => new Promise((r) => (grant = r)));
    toggle();
    toggle();
    grant(inp);
    await flush();
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(hold.mock.calls).toEqual([[true], [false]]);
  });
  it("shows note, cents and the stroke, and says when it is in tune", async () => {
    mount(async () => fakeInput());
    toggle();
    await flush();
    signal = tone(hz(A2, 18));
    tick(40);
    expect(state()).toBe("on");
    expect($("[data-note]").textContent).toBe("A2");
    expect($("[data-cents]").textContent).toBe("+18 Cent");
    expect(parseFloat(/-?[\d.]+/.exec($("[data-needle]").style.transform)![0])).toBeCloseTo(18, 0);
    signal = tone(hz(A2, -1));
    tick(60);
    expect(state()).toBe("tuned");
    expect($("[data-cents]").textContent).toBe("stimmt");
  });
  it("the stroke of a new note is there at once", async () => {
    mount(async () => fakeInput());
    toggle();
    await flush();
    signal = tone(hz(A2, 40));
    tick(40);
    signal = tone(hz(50, -30));
    tick(4);
    expect($("[data-note]").textContent).toBe("D3");
    expect(parseFloat(/-?[\d.]+/.exec($("[data-needle]").style.transform)![0])).toBeCloseTo(-30, 0);
  });
  it("the strobe runs with the deviation and stands in tune and in silence", async () => {
    mount(async () => fakeInput());
    toggle();
    await flush();
    const run = (cents: number | null) => {
      signal = cents === null ? quiet : tone(hz(A2, cents));
      tick(30);
      const from = offset();
      tick(5);
      return Math.round((offset() - from) * 10) / 10;
    };
    const right = run(20), left = run(-20);
    expect(right).toBeGreaterThan(0);
    expect(left).toBeLessThan(0);
    expect(run(0)).toBe(0);
    expect(run(null)).toBe(0);
    expect(state()).toBe("idle");
    expect($("[data-cents]").textContent).toBe("Spiel eine Saite");
  });
  it.each(["denied", "insecure", "notFound", "busy", "unsupported", "other"] as InputErrorKind[])("error %s: its text and a link to the guitar page", async (kind) => {
    const { hold } = mount(async () => Promise.reject(new InputError(kind, "x")));
    toggle();
    await flush();
    expect(state()).toBe("error");
    expect($("[data-cents]").textContent!.length).toBeGreaterThan(20);
    expect($(".tn a").getAttribute("href")).toBe("#/gitarre");
    toggle();
    expect(hold).toHaveBeenLastCalledWith(false);
  });
  it("the device goes while tuning: it says so, and opening again tries again", async () => {
    const inp = fakeInput(), { open } = mount(async () => inp);
    toggle();
    await flush();
    signal = tone(hz(A2, 5));
    tick(20);
    inp.end();
    expect(state()).toBe("error");
    expect($("[data-cents]").textContent).toContain("Gerät getrennt");
    expect(frames).toHaveLength(0);
    toggle();
    toggle();
    await flush();
    expect(open).toHaveBeenCalledTimes(2);
    expect(state()).toBe("idle");
  });
  it("listens on the saved channel, on the first when the device lacks it, and changes no setting", async () => {
    const { shared } = mount(async () => fakeInput({ channels: 8, on: 6 }), (s) => Object.assign(s.settings.input, { deviceId: "helix", deviceLabel: "Line 6 Helix", channel: 7 }));
    const before = JSON.stringify(shared.settings);
    toggle();
    await flush();
    signal = tone(hz(A2, 0));
    tick(20);
    expect($("[data-note]").textContent).toBe("A2");
    toggle();
    expect(JSON.stringify(shared.settings)).toBe(before);
  });
  it("the saved device is missing: the default one, named, and the setting stays", async () => {
    const { shared } = mount(async (o) => (o.deviceId ? Promise.reject(new InputError("notFound", "x")) : fakeInput({ id: "mic", label: "Mikrofon" })), (s) => Object.assign(s.settings.input, { deviceId: "helix", deviceLabel: "Line 6 Helix", channel: 7 }));
    const before = JSON.stringify(shared.settings);
    toggle();
    await flush();
    signal = tone(hz(A2, 0));
    tick(20);
    expect($("[data-note]").textContent).toBe("A2"); // channel 7 of a device with one
    expect($(".tn").textContent).toContain("Line 6 Helix");
    expect(JSON.stringify(shared.settings)).toBe(before);
  });
  it("names the concert pitch only when it is not 440", async () => {
    mount(async () => fakeInput());
    toggle();
    expect($("[data-a4]").hidden).toBe(true);
    bar!.destroy();
    mount(async () => fakeInput(), (s) => (s.settings.calibration.a4 = 442));
    toggle();
    expect($("[data-a4]").hidden).toBe(false);
    expect($("[data-a4]").textContent).toBe("A = 442 Hz");
  });
  it("Space closes it and goes on to the page; not from a field or the bar's buttons", async () => {
    const { hold } = mount(async () => fakeInput());
    const seen: [string, boolean][] = [];
    const onWindow = (e: KeyboardEvent) => seen.push([e.key, hold.mock.calls.at(-1)![0]]);
    window.addEventListener("keydown", onWindow);
    const space = (el: Element) => el.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    const field = document.createElement("input");
    document.body.append(field);
    toggle();
    space(field);
    space($('[data-slot="tuner"] [data-open]'));
    expect($("[data-panel]").hidden).toBe(false);
    seen.length = 0;
    space(document.body);
    expect($("[data-panel]").hidden).toBe(true);
    expect(seen).toEqual([[" ", false]]); // the page was let go before the key reached it
    space(document.body);
    expect(hold).toHaveBeenCalledTimes(2); // nothing listens any more
    window.removeEventListener("keydown", onWindow);
  });
});
