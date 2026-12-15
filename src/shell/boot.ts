// Starts Inlay Sessions: loads the whole state, renders the route, saves (debounced), keeps tabs in sync and runs the
// practice-time bar. Pages of the shell itself come from shellPages; tools bring their own.
import { mountPearlDefs } from "../shared/pearl";
import { mountSettingsMenu } from "./settings-menu";
import { dataPage } from "./data-page";
import { guitarPage } from "./guitar-page";
import { homePage } from "./home";
import { logPage } from "./log-page";
import { setLocale, t } from "./i18n";
import { showNotice } from "./notice";
import { runLegacyImports } from "./legacy";
import { openPersistence, requestPersistence } from "./persist";
import { restore } from "./practice";
import { practicePage, renderToolPractice } from "./practice-page";
import { registerPwa } from "./pwa";
import { resolve, type ShellRoute } from "./router";
import { scheduleSkeleton } from "./skeleton";
import { applyTheme } from "./theme";
import { mountTracker } from "./tracker";
import { createRecorder } from "./recorder";
import { createTuner } from "./tuner";
import type { ShellCtx, ShellPage, Tool, ToolCtx, Whole } from "./types";
import { loadWhole, serializeWhole, STORAGE_KEY } from "./whole";

const SAVE_DEBOUNCE_MS = 250;
const CHANNEL = "inlay-sessions"; // never "notelearner": the old app may run on this origin at the same time

const shellPages: Record<ShellRoute, ShellPage> = { home: homePage, zeit: practicePage, log: logPage, gitarre: guitarPage, daten: dataPage };

/** Why the page must keep quiet (the tuner open, the recorder playing): it hears the first reason and the last. */
export function holdReasons(page: () => ((held: boolean) => void) | undefined) {
  const why = new Set<string>();
  return {
    set(reason: "tuner" | "play", on: boolean) {
      const was = why.size > 0;
      if (on) why.add(reason);
      else why.delete(reason);
      if (was !== why.size > 0) page()?.(!was);
    },
    /** The page is left: the next one starts unheld. */
    clear: () => why.clear(),
  };
}

export async function boot(tools: Tool[], opts: { standalone: boolean; pwa: boolean }) {
  const root = document.getElementById("app")!;
  const banner = document.createElement("div");
  banner.className = "save-error";
  banner.setAttribute("data-save-error", "");
  banner.setAttribute("role", "alert");
  banner.hidden = true;
  root.before(banner);

  const stopSkeleton = scheduleSkeleton(root, location.hash); // only appears if loading is slow
  const ls = localStorage;
  const onBlocked = () => {
    banner.hidden = false;
    banner.textContent = t().dbBlocked; // loading goes on by itself once the other tab is closed
  };
  const p = await openPersistence({ idb: typeof indexedDB !== "undefined" ? indexedDB : undefined, ls, now: Date.now(), tools, onBlocked });
  if (banner.textContent === t().dbBlocked) banner.hidden = true;
  const db = p.db;
  let whole = p.whole;
  if (db)
    db.onSuperseded = () => {
      banner.textContent = t().dbReplaced; // a newer build took the database over: this page must be reloaded
      banner.hidden = false;
    };

  const applyState = () => {
    const s = whole.shared.settings;
    setLocale(s.lang, s.naming, tools);
    applyTheme(s.theme);
    for (const tool of tools) tool.onState?.(whole.tools[tool.id]);
    banner.textContent = t().saveError;
  };
  applyState();
  restore(whole.shared.practice, Date.now());

  // other tabs learn about our writes through this channel (IndexedDB has no storage event)
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : null;
  let lastWritten = db ? null : ls.getItem(STORAGE_KEY);
  let pending: ReturnType<typeof setTimeout> | undefined;
  let writing: Promise<void> = Promise.resolve();

  const flush = () => {
    clearTimeout(pending);
    pending = undefined;
    if (!db) return writing;
    writing = db
      .save(whole)
      .then((wrote) => {
        banner.hidden = true;
        if (wrote) channel?.postMessage("saved");
      })
      .catch(() => {
        if (db?.superseded) banner.textContent = t().dbReplaced;
        banner.hidden = false;
      });
    return writing;
  };

  const save = (): boolean => {
    if (db) {
      // bundle quick successive changes into one transaction
      clearTimeout(pending);
      pending = setTimeout(flush, SAVE_DEBOUNCE_MS);
      return true;
    }
    try {
      // skip identical writes: every write wakes the other tabs (see the storage listener below)
      const text = serializeWhole(whole, tools);
      if (text !== lastWritten) ls.setItem(STORAGE_KEY, text);
      lastWritten = text;
      banner.hidden = true;
      return true;
    } catch {
      banner.hidden = false;
      return false;
    }
  };

  const replace = async (w: Whole): Promise<boolean> => {
    const before = whole;
    whole = w;
    if (!db) return save();
    try {
      clearTimeout(pending);
      await db.replaceAll(w);
      channel?.postMessage("saved");
      return true;
    } catch {
      whole = before; // the database kept the old data: keep working on it, not on what failed to save
      banner.hidden = false;
      return false;
    }
  };

  // carry over what the apps the tools came from stored (once; their storage is only read)
  const legacy = await runLegacyImports({ idb: typeof indexedDB !== "undefined" ? indexedDB : undefined, ls, now: Date.now() }, tools, whole, replace);
  if (legacy.imported.length) {
    applyState();
    restore(whole.shared.practice, Date.now()); // clocks carried over running: stop them at their last save
  }

  let area = "shell";
  const trackerCtx = { get shared() { return whole.shared; }, save };
  let hold: ((held: boolean) => void) | undefined; // what the page on screen does while it must keep quiet
  const holding = holdReasons(() => hold);
  // built once: a take outlives a new bar
  const recorder = createRecorder({ shared: () => whole.shared, hold: (on) => holding.set("play", on), changed: () => tracker.render() });
  const mountBar = () => mountTracker(trackerCtx, () => area, [createTuner({ shared: () => whole.shared, hold: (on) => holding.set("tuner", on) }), recorder]);
  let tracker = mountBar();
  let quiet = false; // the page on screen asked to cover the bar's times
  const onLocale = () => {
    banner.textContent = t().saveError;
    tracker.destroy();
    tracker = mountBar();
    tracker.quiet(quiet);
  };

  const ctxs = new Map<string, ToolCtx<any>>();
  const ctx = (tool: Tool): ToolCtx<any> => {
    if (!ctxs.has(tool.id))
      ctxs.set(tool.id, {
        get shared() { return whole.shared; },
        get state() { return whole.tools[tool.id]; },
        set state(v) { whole.tools[tool.id] = v; },
        save,
        notice: showNotice,
        ping: () => tracker.ping(),
        pauseTracking: () => tracker.pauseAuto(),
        onHold: (cb) => void (hold = cb),
        quiet: (on) => tracker.quiet((quiet = on)),
        onLocale,
        storage: p.kind,
        practiceView: (el) => renderToolPractice(el, whole, tools, tool.id),
      });
    return ctxs.get(tool.id)!;
  };
  const shellCtx: ShellCtx = {
    get whole() { return whole; },
    tools,
    save,
    replace,
    notice: showNotice,
    onLocale: () => {
      applyState();
      onLocale();
    },
    storage: p.kind,
    stats: async () => (db ? db.stats() : null),
  };

  let cleanup: (() => void) | void;
  function render() {
    const r = resolve(location.hash, tools, opts.standalone);
    if (r.kind === "redirect") {
      location.hash = r.to;
      return;
    }
    hold = undefined; // first: route closes the panel, and the page being left must not start again
    holding.clear();
    tracker.quiet((quiet = false));
    recorder.leave();
    tracker.route(area); // book running clocks to the page being left
    area = r.area;
    cleanup?.();
    root.replaceChildren();
    root.dataset.tool = r.kind === "tool" ? r.tool.id : "shell"; // tool styles are scoped to it
    cleanup = r.kind === "tool" ? r.page(root, ctx(r.tool), r.arg) : shellPages[r.route](root, shellCtx);
  }

  function takeOver(w: Whole) {
    // a tool page whose own state and settings did not change keeps running (the metronome, a measurement): the rest
    // is taken over under it, with its objects kept so the page's later writes still land
    const id = root.dataset.tool, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    if (id && id !== "shell" && same(w.tools[id], whole.tools[id]) && same(w.shared.settings, whole.shared.settings)) {
      w.tools[id] = whole.tools[id];
      w.shared.settings = whole.shared.settings;
      whole = w;
      applyState();
      return;
    }
    whole = w;
    applyState();
    onLocale();
    render();
    menu?.refresh(); // its language may have changed
    showNotice(t().takenOver); // the page was rebuilt from another tab's save: say why
  }

  let menu: ReturnType<typeof mountSettingsMenu> | undefined; // mounted after the first page
  const onHash = () => {
    menu?.refresh(true); // a new page closes the settings menu
    render();
  };
  const onPageHide = () => void flush();
  const onVisibility = () => document.visibilityState === "hidden" && void flush();
  window.addEventListener("hashchange", onHash);
  // leaving or hiding the page: write now instead of after the debounce
  window.addEventListener("pagehide", onPageHide);
  document.addEventListener("visibilitychange", onVisibility);
  // another tab saved: write our own pending changes first (rows only append), then take over the merged state
  channel?.addEventListener("message", async () => {
    if (!db || db.superseded) return;
    await flush();
    const fresh = await db.load().catch(() => null); // a failing read keeps this tab's state; the next save reports it
    if (fresh) takeOver(fresh);
  });
  const onStorage = (e: StorageEvent) => {
    if (db || e.key !== STORAGE_KEY || e.newValue === null || e.newValue === lastWritten) return;
    lastWritten = e.newValue;
    takeOver(loadWhole(ls, tools, Date.now()));
  };
  window.addEventListener("storage", onStorage);

  const removePearl = mountPearlDefs(); // the pearl the logos are painted with
  stopSkeleton();
  render();
  // the gear at the top right of every page; a change is stored, applied and drawn at once
  menu = mountSettingsMenu({
    settings: () => whole.shared.settings,
    changed: (key) => {
      save();
      applyState();
      if (key === "theme") return; // colours only: a playing metronome or a running drill keeps going
      onLocale();
      render();
    },
  });
  if (legacy.failed.length) showNotice(t().legacyFailed);
  else if (legacy.imported.length) showNotice(t().legacyImported);
  if (opts.pwa) registerPwa(); // offline and install, only on the hosted version
  // ask once for persistent storage so the browser does not evict the data when space runs low
  if (await requestPersistence(typeof navigator !== "undefined" ? navigator.storage : undefined, whole.shared)) save();

  return {
    /** For tests: remove everything boot added. */
    destroy() {
      cleanup?.();
      clearTimeout(pending);
      tracker.destroy();
      channel?.close();
      db?.close();
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
      banner.remove();
      menu?.destroy();
      removePearl();
    },
    area: () => area,
    ctx: (id: string) => ctx(tools.find((tool) => tool.id === id)!),
    whole: () => whole,
  };
}
