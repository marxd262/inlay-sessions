// One open guitar input shared by every page and tool. Pages take a handle and close it when they leave; the device
// stays open for a short grace period, so moving between guitar pages (also across tools) does not reopen it.
import { type AudioInput, openInput } from "./input";

export const RELEASE_GRACE_MS = 1500;

type Opener = (o: { deviceId: string | null }) => Promise<AudioInput>;

export function createHub(open: Opener) {
  let current: AudioInput | null = null;
  let holders = 0;
  let ended = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  const endedListeners = new Set<() => void>();

  const shutdown = () => {
    clearTimeout(closeTimer);
    closeTimer = undefined;
    current?.close();
    current = null;
    holders = 0;
    endedListeners.clear();
  };

  // opens run one after another: two pages (or a double click) asking at once share one device
  let queue: Promise<unknown> = Promise.resolve();
  const open1 = (o: { deviceId: string | null }) => {
    const run = queue.then(() => acquire(o));
    queue = run.catch(() => {});
    return run;
  };

  async function acquire(o: { deviceId: string | null }): Promise<AudioInput> {
    const fits = current && !ended && (o.deviceId === null || o.deviceId === current.deviceId);
    if (!fits) {
      if (current && !ended) for (const cb of [...endedListeners]) cb(); // other holders lose their device
      shutdown();
      const input = await open(o);
      current = input;
      ended = false;
      input.onEnded(() => {
        ended = true;
        for (const cb of [...endedListeners]) cb();
      });
    }
    clearTimeout(closeTimer);
    closeTimer = undefined;
    holders++;
    const input = current!;
    const mine = new Set<() => void>(); // this handle's chunk subscriptions and ended listeners, removed on close
    let released = false;
    return {
      ...input,
      read: (channel, out) => input.read(channel, out),
      onChunk(l) {
        const off = input.onChunk(l);
        mine.add(off);
        return () => {
          off();
          mine.delete(off);
        };
      },
      setChannel: (ch) => input.setChannel(ch),
      onEnded(cb) {
        endedListeners.add(cb);
        mine.add(() => endedListeners.delete(cb));
      },
      close() {
        if (released) return;
        released = true;
        for (const off of mine) off();
        if (current !== input) return; // already replaced by another device
        holders = Math.max(0, holders - 1);
        if (holders === 0) closeTimer = setTimeout(shutdown, RELEASE_GRACE_MS);
      },
    };
  }
  return {
    open: open1,
    /** A device is open (held, or within the grace period): a page may take it without a new user gesture. */
    isOpen: () => current !== null && !ended,
  };
}

const shared = createHub(openInput);
/** The app's shared input: pages open their handle through this instead of openInput. */
export const openShared = shared.open;
export const sharedInputOpen = shared.isOpen;
