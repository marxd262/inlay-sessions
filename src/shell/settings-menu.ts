// The gear at the top right of every page: the settings that hold for the whole app (design, note names, language).
// Later the guitar's tuning and strings, quick to change for players with several guitars, belong here too.
import { ICON } from "../shared/icons";
import { LANG_NAMES, NAMING_NAMES, t } from "./i18n";
import type { Lang, Naming, SharedSettings, Theme } from "./types";

const options = (names: Record<string, string>, cur: string) =>
  Object.entries(names).map(([v, n]) => `<option value="${v}"${v === cur ? " selected" : ""}>${n}</option>`).join("");

export type SettingKey = "theme" | "naming" | "lang";

/** changed: the app stores and applies the setting; only note names and language need the page drawn again (boot). */
export function mountSettingsMenu(o: { settings: () => SharedSettings; changed: (key: SettingKey) => void }) {
  const host = document.createElement("div");
  host.className = "shell-top";
  document.body.prepend(host);
  let open = false;
  const $ = <E extends HTMLElement>(sel: string) => host.querySelector<E>(sel)!;

  function render(focus?: string) {
    const s = o.settings(), tr = t(), th = tr.home;
    host.innerHTML = `<div class="shell-top-row"><div class="settings-wrap">
      <button type="button" class="icon-btn" data-app-settings-btn aria-label="${tr.settings}" title="${tr.settings}" aria-haspopup="dialog" aria-expanded="${open}" aria-controls="app-settings">${ICON.gear}</button>
      <div class="settings-pop" id="app-settings" role="group" aria-label="${tr.settings}" data-app-settings${open ? "" : " hidden"}>
        <h2>${tr.settings}</h2>
        <label>${th.theme} <select data-theme-select>${options(th.themes, s.theme)}</select></label>
        <label>${th.naming} <select data-naming>${options(NAMING_NAMES, s.naming)}</select></label>
        <label>${th.language} <select data-lang>${options(LANG_NAMES, s.lang)}</select></label>
      </div></div></div>`;
    $("[data-app-settings-btn]").addEventListener("click", () => setOpen(!open));
    const pick = <T extends string>(sel: string, key: SettingKey, set: (v: T) => void) =>
      $<HTMLSelectElement>(sel).addEventListener("change", (e) => {
        set((e.target as HTMLSelectElement).value as T);
        o.changed(key);
        render(sel); // the menu speaks the new language; the focus stays on the select
      });
    pick<Theme>("[data-theme-select]", "theme", (v) => (s.theme = v));
    pick<Naming>("[data-naming]", "naming", (v) => (s.naming = v));
    pick<Lang>("[data-lang]", "lang", (v) => (s.lang = v));
    if (focus) $<HTMLElement>(focus).focus();
  }
  function setOpen(v: boolean, refocus = false) {
    open = v;
    $("[data-app-settings]").hidden = !open;
    $("[data-app-settings-btn]").setAttribute("aria-expanded", String(open));
    if (open) $<HTMLSelectElement>("[data-app-settings] select").focus();
    else if (refocus) $<HTMLButtonElement>("[data-app-settings-btn]").focus();
  }
  // the Esc that closes the menu is used up: it must not also end a running drill or card round (they listen on window)
  const onKey = (e: KeyboardEvent) => open && e.key === "Escape" && (e.preventDefault(), e.stopPropagation(), setOpen(false, true));
  const onDown = (e: Event) => open && !host.contains(e.target as Node) && setOpen(false);
  document.addEventListener("keydown", onKey);
  document.addEventListener("pointerdown", onDown, true);
  render();

  return {
    /** Draws it again in the current language (another tab changed the settings); a new page closes it. */
    refresh(close = false) {
      if (close) open = false;
      render();
    },
    destroy() {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown, true);
      host.remove();
    },
  };
}
