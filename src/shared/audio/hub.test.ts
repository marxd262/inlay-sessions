import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHub, RELEASE_GRACE_MS } from "./hub";
import type { AudioInput } from "./input";

type Fake = AudioInput & { closed: boolean; end(): void };
function fakeOpener() {
  const opened: Fake[] = [];
  const open = vi.fn(async (o: { deviceId: string | null }) => {
    const ended: (() => void)[] = [];
    const f = {
      sampleRate: 48000, bufferSize: 2048, channels: 2, requestedChannels: 32, deviceId: o.deviceId ?? "default", deviceLabel: "Helix",
      filters: {}, baseLatency: null, outputLatency: null, ctx: {} as AudioContext,
      read: vi.fn(), onChunk: vi.fn(() => () => {}), setChannel: vi.fn(),
      onEnded: (cb: () => void) => void ended.push(cb),
      closed: false,
      close() { f.closed = true; },
      end() { for (const cb of ended) cb(); },
    } as Fake;
    opened.push(f);
    return f;
  });
  return { open, opened };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("shared input", () => {
  it("acquire within the grace period reuses the open device", async () => {
    const { open, opened } = fakeOpener();
    const hub = createHub(open);
    const a = await hub.open({ deviceId: "helix" });
    const b = await hub.open({ deviceId: "helix" });
    expect(open).toHaveBeenCalledTimes(1);
    a.close();
    b.close(); // a page left …
    vi.advanceTimersByTime(RELEASE_GRACE_MS - 1);
    const c = await hub.open({ deviceId: "helix" }); // … and the next one came in time
    expect(open).toHaveBeenCalledTimes(1);
    expect(opened[0].closed).toBe(false);
    c.close();
    vi.advanceTimersByTime(RELEASE_GRACE_MS);
    expect(opened[0].closed).toBe(true);
    expect(RELEASE_GRACE_MS).toBe(1500);
  });

  it("asking for the default device takes whatever is open", async () => {
    const { open } = fakeOpener();
    const hub = createHub(open);
    await hub.open({ deviceId: "helix" });
    await hub.open({ deviceId: null });
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("another device id reopens", async () => {
    const { open, opened } = fakeOpener();
    const hub = createHub(open);
    await hub.open({ deviceId: "a" });
    await hub.open({ deviceId: "b" });
    expect(open).toHaveBeenCalledTimes(2);
    expect(opened[0].closed).toBe(true);
  });

  it("switching the device tells the other holders theirs is gone", async () => {
    const { open } = fakeOpener();
    const hub = createHub(open);
    const a = await hub.open({ deviceId: "a" });
    const gone = vi.fn();
    a.onEnded(gone);
    await hub.open({ deviceId: "b" });
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("two opens at once share one device, and it closes once both let go", async () => {
    const { open, opened } = fakeOpener();
    const hub = createHub(open);
    const [a, b] = await Promise.all([hub.open({ deviceId: "a" }), hub.open({ deviceId: "a" })]);
    expect(open).toHaveBeenCalledTimes(1);
    a.close();
    b.close();
    vi.advanceTimersByTime(RELEASE_GRACE_MS);
    expect(opened.every((d) => d.closed)).toBe(true);
  });

  it("knows whether a device is open for the next page", async () => {
    const { open } = fakeOpener();
    const hub = createHub(open);
    expect(hub.isOpen()).toBe(false);
    const a = await hub.open({ deviceId: "a" });
    a.close();
    expect(hub.isOpen()).toBe(true); // within the grace period
    vi.advanceTimersByTime(RELEASE_GRACE_MS);
    expect(hub.isOpen()).toBe(false);
  });

  it("ended reaches every holder", async () => {
    const { open, opened } = fakeOpener();
    const hub = createHub(open);
    const a = await hub.open({ deviceId: "helix" });
    const b = await hub.open({ deviceId: "helix" });
    const seen: string[] = [];
    a.onEnded(() => seen.push("a"));
    b.onEnded(() => seen.push("b"));
    opened[0].end();
    expect(seen).toEqual(["a", "b"]);
    const c = await hub.open({ deviceId: "helix" }); // an ended device is not handed out again
    expect(open).toHaveBeenCalledTimes(2);
    c.close();
  });

  it("a released handle no longer hears chunks it subscribed to", async () => {
    const { open, opened } = fakeOpener();
    const unsub = vi.fn();
    const hub = createHub(open);
    const a = await hub.open({ deviceId: "helix" });
    (opened[0].onChunk as ReturnType<typeof vi.fn>).mockReturnValue(unsub);
    a.onChunk(() => {});
    a.close();
    expect(unsub).toHaveBeenCalled();
    a.close(); // twice is harmless
  });
});
