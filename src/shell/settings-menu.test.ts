// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { setLocale } from "./i18n";
import { mountSettingsMenu } from "./settings-menu";
import { defaultShared } from "./whole";

let menu: ReturnType<typeof mountSettingsMenu> | undefined;
afterEach(() => {
  menu?.destroy();
  menu = undefined;
  setLocale("de", "en");
  document.body.innerHTML = "";
});

function mount() {
  const settings = defaultShared().settings;
  settings.lang = "de";
  setLocale("de", settings.naming);
  const changed = vi.fn(() => setLocale(settings.lang, settings.naming)); // boot applies and re-renders
  menu = mountSettingsMenu({ settings: () => settings, changed });
  const $ = <E extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<E>(sel)!;
  return { settings, changed, $ };
}
const pick = (el: HTMLSelectElement, v: string) => {
  el.value = v;
  el.dispatchEvent(new Event("change", { bubbles: true }));
};

describe("the settings menu", () => {
  it("a gear opens the app's settings; Esc and a click outside close them, the focus goes back to the gear", () => {
    const { $ } = mount();
    const gear = $<HTMLButtonElement>("[data-app-settings-btn]");
    expect(gear.getAttribute("aria-label")).toBe("Einstellungen");
    expect($("[data-app-settings]").hidden).toBe(true);
    gear.click();
    expect($("[data-app-settings]").hidden).toBe(false);
    expect(gear.getAttribute("aria-expanded")).toBe("true");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect($("[data-app-settings]").hidden).toBe(true);
    expect(document.activeElement).toBe($("[data-app-settings-btn]"));
    $<HTMLButtonElement>("[data-app-settings-btn]").click();
    document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    expect($("[data-app-settings]").hidden).toBe(true);
  });

  it("language, note names and design are stored and applied; the menu then speaks the new language and stays open", () => {
    const { settings, changed, $ } = mount();
    $<HTMLButtonElement>("[data-app-settings-btn]").click();
    pick($("[data-theme-select]"), "dark");
    pick($("[data-naming]"), "solfege");
    pick($("[data-lang]"), "en");
    expect([settings.theme, settings.naming, settings.lang]).toEqual(["dark", "solfege", "en"]);
    expect(changed.mock.calls).toEqual([["theme"], ["naming"], ["lang"]]); // the app redraws only for what needs it
    expect($("[data-app-settings]").hidden).toBe(false);
    expect($("[data-lang]").closest("label")!.textContent).toContain("Language");
    expect(document.activeElement).toBe($("[data-lang]"));
  });

  it("Esc that closes the menu goes no further: a running drill or card round is not ended by it", () => {
    const { $ } = mount();
    const page = vi.fn();
    window.addEventListener("keydown", page);
    $<HTMLButtonElement>("[data-app-settings-btn]").click();
    $("[data-app-settings] h2").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); // focus left the selects
    expect($("[data-app-settings]").hidden).toBe(true);
    expect(page).not.toHaveBeenCalled();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); // closed: Esc is the page's again
    expect(page).toHaveBeenCalledTimes(1);
    window.removeEventListener("keydown", page);
  });

  it("a click inside the open menu does not close it", () => {
    const { $ } = mount();
    $<HTMLButtonElement>("[data-app-settings-btn]").click();
    $("[data-lang]").dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    expect($("[data-app-settings]").hidden).toBe(false);
  });

  it("destroy removes the gear and its listeners", () => {
    mount();
    menu!.destroy();
    menu = undefined;
    expect(document.querySelector("[data-app-settings-btn]")).toBeNull();
  });
});
