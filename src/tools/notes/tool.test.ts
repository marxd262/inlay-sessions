// @vitest-environment happy-dom
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { boot } from "../../shell/boot";
import { defaultWhole, exportJson } from "../../shell/whole";
import { effectiveMs, setGuitarScale } from "./core/stats";
import type { AppState } from "./core/store";
import { notesApp } from "./core/testutil";
import { notesTool } from "./tool";
import { homePage } from "./ui/home";

const flush = () => new Promise((r) => setTimeout(r, 0));
let handle: Awaited<ReturnType<typeof boot>> | undefined;
afterEach(() => {
  handle?.destroy();
  handle = undefined;
  notesTool.setLocale!("de", "en");
  setGuitarScale({ name2pos: 1, guitar: 1 });
  vi.unstubAllGlobals();
});

describe("Inlay Notes as a tool", () => {
  it("names its routes and practice areas", () => {
    expect(Object.keys(notesTool.routes).sort()).toEqual(["", "auswahl", "check", "drill", "fortschritt", "fortschritt/zeit", "karten", "weak"]);
    expect(["karten", "drill", "weak", "check", "auswahl", "fortschritt", "fortschritt/zeit", ""].map(notesTool.area)).toEqual(["karten", "drill", "weak", "check", "auswahl", "other", "other", "other"]);
    expect(notesTool.text().areas).toMatchObject({ karten: "Karten", drill: "Drill", weak: "Schwachstellen", check: "Täglicher Check", auswahl: "Freies Üben" }); // German, like the others
    notesTool.setLocale!("en", "en");
    expect(notesTool.text().areas).toMatchObject({ check: "Daily check" });
  });

  it("the tile summary counts the unlocked cards", () => {
    expect(notesTool.summary!(notesTool.data.defaults(), defaultWhole([notesTool]).shared)).toMatch(/^\d+ von \d+ Karten frei$/);
  });

  // moved from NoteLearner's locale tests: the switch is on the shell's start page, Notes follows
  it("switches its language with the shell", () => {
    notesTool.setLocale!("en", "en");
    const root = document.createElement("div");
    homePage(root, notesApp());
    expect(root.textContent).toContain("Continue");
  });
  it("switches its note names with the shell: German shows H on the fretboard", () => {
    notesTool.setLocale!("de", "de");
    const root = document.createElement("div");
    homePage(root, notesApp());
    const labels = [...root.querySelectorAll("svg.fretboard text.string-label")].map((t) => t.textContent);
    expect(labels).toContain("H");
  });

  // moved from NoteLearner's guitar review tests: importing now happens on the shell's data page
  it("an import through the shell refreshes the guitar factor", async () => {
    (globalThis as { indexedDB?: IDBFactory }).indexedDB = new IDBFactory();
    document.body.innerHTML = `<div id="app"></div>`;
    location.hash = "#/daten";
    handle = await boot([notesTool], { standalone: false, pwa: false });
    setGuitarScale({ name2pos: 3000, guitar: 5000 });
    const backup = defaultWhole([notesTool]);
    (backup.tools.notes as AppState).settings.targetMs = { pos2name: 3000, name2pos: 2000, guitar: 8000 };
    vi.stubGlobal("confirm", () => true);
    const input = document.querySelector<HTMLInputElement>("[data-import]")!;
    Object.defineProperty(input, "files", { value: [new File([exportJson(backup, [notesTool])], "b.json")] });
    input.dispatchEvent(new Event("change"));
    const scaled = () => effectiveMs({ ts: 0, ms: 8000, correct: true, input: "guitar" });
    for (const end = Date.now() + 2000; scaled() !== 2000 && Date.now() < end; ) await flush();
    expect(scaled()).toBe(2000);
    for (const end = Date.now() + 2000; !document.querySelector(".msg")?.textContent && Date.now() < end; ) await flush(); // the import has finished writing
  });
});
