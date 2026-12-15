// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureChunk } from "../shared/audio/capture";
import { type AudioInput, InputError, type InputErrorKind } from "../shared/audio/input";
import { MAX_S } from "../shared/audio/take";
import { type BarTool, createBar } from "./bar";
import { createRecorder } from "./recorder";
import { inputFailure } from "./tuner";
import { defaultShared } from "./whole";

const SR = 8000;
const flush = () => new Promise((r) => setTimeout(r, 0));
let frames: ((t: number) => void)[] = [];
const tick = () => frames.shift()?.(0);

function fakeInput(o: { channels?: number } = {}) {
  let ended: (() => void) | undefined;
  const listeners = new Set<(c: CaptureChunk) => void>();
  const inp = {
    sampleRate: SR, bufferSize: 2048, channels: o.channels ?? 1, requestedChannels: 32, deviceId: "helix", deviceLabel: "Line 6 Helix",
    filters: {}, baseLatency: null, outputLatency: null, ctx: {} as AudioContext,
    onChunk: vi.fn((l: (c: CaptureChunk) => void) => (listeners.add(l), () => void listeners.delete(l))),
    setChannel: vi.fn(), read: () => {},
    onEnded: (cb: () => void) => void (ended = cb), close: vi.fn(),
    end: () => ended?.(),
    /** Seconds of a loud signal, in chunks of 512. */
    push(seconds: number, level = 0.5) {
      for (let n = Math.round(seconds * SR); n > 0; n -= 512) for (const l of [...listeners]) l({ samples: new Float32Array(Math.min(512, n)).fill(level), frame: 0, peaks: new Float32Array(1) });
    },
    get listening() { return listeners.size; },
  };
  return inp as unknown as AudioInput & typeof inp;
}

class FakeAudio extends EventTarget {
  paused = true; currentTime = 0; volume = 1; playbackRate = 1; preservesPitch = false; src = "";
  play = vi.fn(async () => { this.paused = false; this.dispatchEvent(new Event("play")); });
  pause = vi.fn(() => { if (this.paused) return; this.paused = true; this.dispatchEvent(new Event("pause")); });
  removeAttribute(n: string) { if (n === "src") this.src = ""; }
  end() { this.paused = true; this.dispatchEvent(new Event("pause")); this.dispatchEvent(new Event("ended")); }
}

let bar: ReturnType<typeof createBar> | undefined;
let audio: FakeAudio;
const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const slot = () => $('[data-slot="rec"]');
const toggle = () => $('[data-slot="rec"] [data-open]').click();
const state = () => $(".rec").dataset.state;
const press = (what: string) => $(`[data-do="${what}"]`).click();

function mountBar(rec: BarTool) {
  const lead: BarTool = { id: "lead", name: "Zeit", icon: "", value: () => "", running: () => false, panel: () => ({}) };
  bar = createBar({ label: "Werkzeuge", collapse: "", expand: "", lead: { tool: lead, word: "", rest: () => "" }, tools: [rec], collapsed: () => false, setCollapsed: () => {} });
  bar.update(0);
}
function mount(openInput: (o: { deviceId: string | null }) => Promise<AudioInput>, patch: (s: ReturnType<typeof defaultShared>) => void = () => {}) {
  const shared = defaultShared();
  patch(shared);
  const hold = vi.fn(), open = vi.fn(openInput), url = { create: vi.fn(() => `blob:${url.create.mock.calls.length}`), revoke: vi.fn() };
  const rec = createRecorder({
    shared: () => shared, hold, changed: () => bar?.update(0),
    deps: { openInput: open, listInputs: async () => [], raf: (cb) => frames.push(cb), caf: () => (frames = []), audio: () => audio as unknown as HTMLAudioElement, url },
  });
  mountBar(rec);
  return { shared, hold, open, url, rec };
}
async function recorded(seconds = 2) {
  const inp = fakeInput(), m = mount(async () => inp);
  toggle();
  press("rec");
  await flush();
  inp.push(seconds);
  press("stop");
  return { inp, ...m };
}

beforeEach(() => {
  document.body.replaceChildren();
  frames = [];
  audio = new FakeAudio();
});
afterEach(() => {
  bar?.destroy();
  bar = undefined;
});

describe("recorder", () => {
  it("opens the input only while it records, on the saved channel", async () => {
    const inp = fakeInput({ channels: 4 }), { open, hold } = mount(async () => inp, (s) => (s.settings.input.channel = 3));
    toggle();
    expect(state()).toBe("empty");
    expect(open).not.toHaveBeenCalled();
    press("rec");
    expect(state()).toBe("wait");
    await flush();
    expect(state()).toBe("rec");
    expect(inp.setChannel).toHaveBeenCalledWith(2);
    inp.push(1);
    press("stop");
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect(inp.listening).toBe(0);
    expect(state()).toBe("done");
    expect(hold).not.toHaveBeenCalled(); // recording does not stop the exercise
  });

  it("stopped while the browser still asks: the input does not stay open, nothing is kept", async () => {
    const inp = fakeInput();
    let grant!: (i: AudioInput) => void;
    mount(() => new Promise((r) => (grant = r)));
    toggle();
    press("rec");
    press("stop");
    expect(state()).toBe("empty");
    grant(inp);
    await flush();
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect(inp.listening).toBe(0);
    expect(state()).toBe("empty");
  });

  it("while recording the band runs through the line in the middle, the zero line ahead", async () => {
    const inp = fakeInput();
    mount(async () => inp);
    toggle();
    press("rec");
    await flush();
    inp.push(1);
    tick();
    expect($("[data-line]").style.left).toBe("50%");
    const bars = [...document.querySelectorAll<HTMLElement>("[data-wave] i")];
    expect(bars).toHaveLength(96);
    expect(bars.slice(48).every((b) => b.classList.contains("ahead"))).toBe(true);
    expect(bars.slice(30, 48).every((b) => !b.classList.contains("ahead") && b.style.height === "100%")).toBe(true);
    expect($("[data-time]").textContent).toBe("00:01");
  });

  it("the slot: a red mark and a stop while recording, the length and play after; both without the panel", async () => {
    const inp = fakeInput();
    mount(async () => inp);
    toggle();
    press("rec");
    await flush();
    toggle(); // the panel closes, the recording goes on
    inp.push(3);
    bar!.update(0);
    expect(slot().dataset.mark).toBe("live");
    expect($('[data-slot="rec"] [data-value]').textContent).toBe("00:03");
    const btn = $('[data-slot="rec"] [data-toggle]');
    expect(btn.getAttribute("aria-label")).toBe("Stopp");
    btn.click();
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect(slot().hasAttribute("data-mark")).toBe(false);
    expect(btn.getAttribute("aria-label")).toBe("Anhören");
    btn.click();
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(btn.getAttribute("aria-label")).toBe("Pause");
    expect(slot().classList.contains("running")).toBe(true);
  });

  it("playing holds the page until it pauses, ends or the page is left", async () => {
    const { hold, rec } = await recorded();
    press("play");
    expect(hold.mock.calls).toEqual([[true]]);
    expect(state()).toBe("play");
    press("pause");
    expect(hold.mock.calls).toEqual([[true], [false]]);
    press("play");
    audio.end();
    expect(hold.mock.calls).toEqual([[true], [false], [true], [false]]);
    expect(state()).toBe("done");
    press("play");
    rec.leave();
    expect(audio.paused).toBe(true);
    expect(hold.mock.calls.at(-1)).toEqual([false]);
    expect(hold).toHaveBeenCalledTimes(6);
  });

  it("played from outside (media keys) it still holds the page", async () => {
    const { hold } = await recorded();
    audio.paused = false;
    audio.dispatchEvent(new Event("play"));
    expect(hold.mock.calls).toEqual([[true]]);
    expect($('[data-slot="rec"] [data-toggle]').getAttribute("aria-label")).toBe("Pause");
  });

  it("says when it records the default device because the saved one is missing", async () => {
    const inp = fakeInput();
    mount(async ({ deviceId }) => { if (deviceId) throw new InputError("notFound", "gone"); return inp; }, (s) => Object.assign(s.settings.input, { deviceId: "helix-id", deviceLabel: "Line 6 HX" }));
    toggle();
    press("rec");
    await flush();
    await flush();
    expect(state()).toBe("rec");
    expect($("[data-note]").textContent).toContain("Line 6 HX");
  });

  it("a click on the take jumps there and plays", async () => {
    await recorded(4);
    const wave = $("[data-wave]");
    wave.getBoundingClientRect = () => ({ left: 100, width: 200 }) as DOMRect;
    wave.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 150 }));
    expect(audio.currentTime).toBeCloseTo(1, 1);
    expect(audio.play).toHaveBeenCalled();
  });

  it("volume and tempo appear with a take and set the playback; the pitch stays", async () => {
    const inp = fakeInput();
    mount(async () => inp);
    toggle();
    const extras = () => [...document.querySelectorAll<HTMLElement>("[data-extra]")].map((e) => e.style.visibility);
    expect(extras()).toEqual(["hidden", "hidden"]);
    press("rec");
    await flush();
    expect(extras()).toEqual(["hidden", "hidden"]);
    inp.push(1);
    press("stop");
    expect(extras()).toEqual(["", ""]);
    const vol = $("[data-volume]") as HTMLInputElement;
    expect(vol.value).toBe("80");
    expect(audio.volume).toBe(0.8);
    vol.value = "50";
    vol.dispatchEvent(new Event("input", { bubbles: true }));
    expect(audio.volume).toBe(0.5);
    $('[data-speed="0.75"]').click();
    expect(audio.playbackRate).toBe(0.75);
    expect($('[data-speed="0.75"]').getAttribute("aria-pressed")).toBe("true");
    expect(audio.preservesPitch).toBe(true);
  });

  it("new replaces the take, discard empties it; both let go of the old one", async () => {
    const { url, inp } = await recorded();
    expect(audio.src).toBe("blob:1");
    press("rec");
    await flush();
    expect(url.revoke).toHaveBeenCalledWith("blob:1");
    inp.push(1);
    press("stop");
    expect(audio.src).toBe("blob:2");
    press("play");
    press("discard");
    expect(audio.paused).toBe(true);
    expect(url.revoke).toHaveBeenCalledWith("blob:2");
    expect(audio.src).toBe("");
    expect(state()).toBe("empty");
    expect($('[data-slot="rec"] [data-value]').hidden).toBe(true);
  });

  it("stops by itself at five minutes and keeps the take", async () => {
    const inp = fakeInput();
    mount(async () => inp);
    toggle();
    press("rec");
    await flush();
    inp.push(MAX_S + 1);
    expect(state()).toBe("done");
    expect(inp.close).toHaveBeenCalledTimes(1);
    expect($("[data-time]").textContent).toBe("00:00 / 05:00");
  });

  it.each<InputErrorKind>(["denied", "insecure", "notFound", "busy", "unsupported", "other"])("%s: its text and a link to the guitar page", async (kind) => {
    mount(async () => { throw new InputError(kind, "boom"); });
    toggle();
    press("rec");
    await flush();
    expect(state()).toBe("error");
    expect($("[data-note]").textContent).toBe(inputFailure(new InputError(kind, "boom")));
    expect($(".rec [data-more] a").getAttribute("href")).toBe("#/gitarre");
    expect($('[data-do="rec"]')).not.toBeNull(); // try again
  });

  it("the device goes while recording: what was recorded stays", async () => {
    const inp = fakeInput();
    mount(async () => inp);
    toggle();
    press("rec");
    await flush();
    inp.push(2);
    inp.end();
    expect(state()).toBe("done");
    expect($("[data-note]").textContent).toBe("Eingang getrennt, die Aufnahme bis hier bleibt");
    expect($("[data-time]").textContent).toBe("00:00 / 00:02");
  });

  it("Space stops playing and goes on to the page; while recording it is the page's alone", async () => {
    const onWindow = vi.fn();
    window.addEventListener("keydown", onWindow);
    const { hold, inp } = await recorded();
    press("play");
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(audio.paused).toBe(true);
    expect(hold.mock.calls.at(-1)).toEqual([false]);
    expect(onWindow).toHaveBeenCalledTimes(1);
    press("rec");
    await flush();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(state()).toBe("rec");
    expect(inp.close).toHaveBeenCalledTimes(1); // only the first take's stop
    window.removeEventListener("keydown", onWindow);
  });

  it("survives a new bar: the recording goes on and is shown in the new one", async () => {
    const inp = fakeInput(), { rec } = mount(async () => inp);
    toggle();
    press("rec");
    await flush();
    bar!.destroy();
    mountBar(rec);
    inp.push(2);
    bar!.update(0);
    expect($('[data-slot="rec"] [data-value]').textContent).toBe("00:02");
    toggle();
    expect(state()).toBe("rec");
  });
});
