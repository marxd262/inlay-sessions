# Phase 1: Shell und Inlay Notes – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** NoteLearner wird mit History zu Inlay Notes, dem ersten Tool einer eigenständig getesteten Shell (Inlay Sessions). Die Shell übernimmt beim ersten Start einmalig die alten NoteLearner-Daten und wird als `index.html` + `notes.html` gebaut und nach GitHub Pages deployt.

**Architecture:** Die Shell (`src/shell/`) besitzt Boot, Router, Registry, Persistenz (IndexedDB `inlay-sessions` + localStorage-Fallback), Übungszeit, Start-, Zeit- und Daten-Seite. Tools (`src/tools/<id>/`) liefern Routen, Datenbereich und einen IndexedDB-Adapter über einen festen Vertrag (`src/shell/types.ts`). Der Datensatz ist `{ shared, tools: { [id]: state } }`.

**Tech Stack:** TypeScript strict, Vite 8, Vitest 5 + happy-dom + fake-indexeddb, vite-plugin-singlefile. Kein Framework, keine neuen Abhängigkeiten.

**Spec:** `docs/superpowers/specs/2026-12-01-phase-1-shell-design.md` (Grundlage: `docs/design/2026-12-01-inlay-sessions-entscheidungen.md`)

## Global Constraints

- Alles läuft per `file://`: keine ES-Module-Worker, kein `fetch` lokaler Dateien.
- Speichernamen: IndexedDB `inlay-sessions`, localStorage `inlay-sessions.v1`, Kanal `inlay-sessions`, Cache-Präfix `inlay-sessions-`, Probe `inlay-sessions.probe`, Korrupt-Sicherung `inlay-sessions.v1.corrupt-<ts>`.
- Namen der alten App (`notelearner`, `notelearner.v1`, `notelearner.v1.corrupt-*`, `notelearner.probe`, Kanal `notelearner`, Caches `notelearner-*`) werden **nur gelesen**. Nie `IdbStore.migrateFrom` oder `loadState` auf alte Daten anwenden (beide schreiben).
- Jeder sichtbare Text über i18n, `de` + `en`, `en` gegen `de` typisiert. Name „Inlay Sessions“, Tool „Inlay Notes“ und Claim „guitar practice that measures, not judges.“ stehen in beiden Sprachen englisch.
- Styling nur mit Tokens aus dem Stylesheet; keine Gradients, Glows, Emoji, Großbuchstaben-Labels. Icons aus `icons.ts`.
- Code und Kommentare englisch, Kommentare erklären das Warum in einer Zeile.
- Tests nie löschen oder abschwächen. Verschobene Tests werden nur an Pfade, Namen und den neuen App-Kontext angepasst.
- Vitest aus `C:/dev/git/inlay-sessions` starten (großes `C:`), sonst schlägt die Suite fehl.
- Eine Aufgabe ist fertig, wenn `npm test`, `npx tsc --noEmit -p .` und `npm run build` grün sind.

## Review Focus

1. **Altes NoteLearner läuft gleichzeitig im anderen Tab** (gleicher Origin): Das Toolkit darf keinen alten Speicher, Kanal oder Cache berühren. → Task 8: Test „alte Speicher bleiben unverändert“ vergleicht IDB-Inhalt und localStorage vor/nach; Task 5: Test, dass nur auf Kanal `inlay-sessions` gesendet wird.
2. **Speichern schlägt während der Übernahme fehl** (Quota voll): Keine Marke setzen, damit der nächste Start erneut übernimmt; alte Daten bleiben. → Task 8: Test „save failure leaves no marker“.
3. **Zwei Toolkit-Tabs beim allerersten Start**: Die Übernahme darf Versuche nicht verdoppeln. → Task 8: Test „import twice gives same row counts“ (Übernahme schreibt per `replaceAll`, nur wenn der neue Speicher leer ist).
4. **Browser verweigert IndexedDB** (z. B. privat, manche `file://`-Setups): localStorage-Fallback inkl. Übernahme aus `notelearner.v1`. → Task 4 und Task 8: Fallback-Tests.
5. **Alter NoteLearner-Export wird in `#/daten` importiert**: läuft durch dieselbe Umwandlung wie die Übernahme. → Task 8: Test „imports an old NoteLearner export“.

---

## Dateistruktur (Ziel)

```
index.html, notes.html                 Vite-Einstiege (Toolkit, Einzelversion)
scripts/build.mjs                      ein Vite-Lauf pro Ziel
scripts/make-icons.mjs                 rendert Icons aus dem Inlay-Zeichen
public/                                sw.js, manifest.webmanifest, icons/ (nur Toolkit)
src/entries/toolkit.ts, notes.ts       registrieren Tools, rufen boot()
src/shared/                            styles.css, icons.ts, fmt.ts, note-names.ts
src/shell/
  types.ts        Vertrag: Tool, ToolData, IdbAdapter, RowWriter, ToolCtx, Shared, Whole
  router.ts       resolve(hash, tools, standalone)
  practice.ts     Übungszeit-Logik (aus notes/core/practice.ts, Schlüssel "<tool>.<area>")
  whole.ts        defaultWhole, normalizeWhole, serializeWhole, Export/Import
  db.ts           ShellDb (IndexedDB)
  persist.ts      openPersistence, requestPersistence (+ localStorage-Fallback)
  legacy.ts       runLegacyImports (Marken, Reihenfolge, Fehlerfälle)
  boot.ts         boot(): speichern, Tab-Sync, Banner, Tracker, Rendern
  i18n.ts, theme.ts, logo.ts, notice.ts, skeleton.ts, pwa.ts, storage-probe.ts
  tracker.ts, practice-view.ts, home.ts, practice-page.ts, data-page.ts
  testing/test-tool.ts                  minimales Tool für Shell-Tests
src/tools/notes/
  tool.ts          das Tool-Objekt
  data.ts          NotesState, defaults/normalize/serialize, IdbAdapter (Versuchs-Diff)
  legacy.ts        Übernahme aus NoteLearner (IDB + localStorage + Export)
  legacy-db.ts     Lese-Kopie von NoteLearners IdbStore (nur open + load)
  core/ drill/ audio/ ui/ logo/          wie NoteLearner, Seiten auf ToolCtx umgestellt
docs/notes/                            NoteLearners docs/
```

---

### Task 1: Repo mit History anlegen

**Files:**
- Create: Repo `C:\dev\git\inlay-sessions` (Klon von `C:\dev\git\NoteLearner`)
- Move: `src/{core,drill,audio,ui}`, `src/main.ts`, `src/styles.css` → `src/tools/notes/…`; `logo/` → `src/tools/notes/logo/`; `docs/` → `docs/notes/`
- Modify: `index.html` (Script-Pfad), `src/tools/notes/ui/logo.ts:1` (Importpfad), `scripts/make-icons.mjs` (Logo-Pfad), `package.json` (`name: "inlay-sessions"`, `description`)

**Interfaces:** Produces: der Baum oben unter `src/tools/notes/` mit unverändertem Verhalten.

- [ ] **Step 1:** Die vorhandenen Dateien `docs/design/2026-12-01-inlay-sessions-entscheidungen.md`, `docs/superpowers/specs/…`, `docs/superpowers/plans/…` in den Scratchpad sichern, Ordner leeren, `git clone C:/dev/git/NoteLearner C:/dev/git/inlay-sessions`, `git remote remove origin`, `npm ci`.
- [ ] **Step 2:** `git mv` aller oben genannten Pfade in **einem** Commit; nur die drei Pfadreferenzen anpassen.
- [ ] **Step 3:** Verifizieren: `npm test` (~460 Tests grün), `npx tsc --noEmit -p .`, `npm run build`. `git log --follow --oneline src/tools/notes/ui/drill.ts | wc -l` > 1.
- [ ] **Step 4: Commit** `refactor: move NoteLearner into src/tools/notes`
- [ ] **Step 5:** Gesicherte Dokumente zurückkopieren, Commit `docs: Inlay Sessions decisions, phase 1 design and plan`.

---

### Task 2: Durchstich Multi-Build

**Files:**
- Create: `notes.html`, `src/entries/toolkit.ts`, `src/entries/notes.ts`, `scripts/build.mjs`
- Modify: `index.html` (lädt `/src/entries/toolkit.ts`), `vite.config.ts`, `package.json` (`"build": "node scripts/build.mjs"`, `"dev:notes": "vite --open /notes.html"`)

**Interfaces:** Produces: `npm run build` → `dist/index.html`, `dist/notes.html`, `dist/sw.js`, `dist/manifest.webmanifest`, `dist/icons/*`. Vorläufig importieren beide Einstiege `../tools/notes/main` (Task 9 stellt auf `boot()` um).

- [ ] **Step 1:** `vite.config.ts` liest `process.env.TARGET` (`toolkit` | `notes`): `build.rollupOptions.input` = `index.html` bzw. `notes.html`, `build.emptyOutDir` nur für `toolkit`, `publicDir` nur für `toolkit` (sonst `false`). Plugins und `base: "./"` wie bisher.
- [ ] **Step 2:** `scripts/build.mjs` ruft `vite build` nacheinander mit `TARGET=toolkit`, dann `TARGET=notes` (über `import { build } from "vite"`), und prüft danach: Beide HTML-Dateien existieren und enthalten kein `<script` mit `src=` und kein `<link rel="stylesheet"` mit `href=`; sonst `process.exit(1)` mit Dateiname.
- [ ] **Step 3:** `npm run build`; Erwartung: beide Dateien, Prüfung still.
- [ ] **Step 4:** Beide Dateien per `file://` in Chromium öffnen (Playwright oder manuell): Startseite rendert, keine Konsolenfehler.
- [ ] **Step 5: Commit** `build: one single-file build per target (toolkit, notes)`

---

### Task 3: Shell-Vertrag und Router

**Files:**
- Create: `src/shell/types.ts`, `src/shell/router.ts`, `src/shell/testing/test-tool.ts`, `src/shared/note-names.ts`
- Move: `src/tools/notes/core/practice.ts` (+ Test) → `src/shell/practice.ts` (`git mv`); `Tool`-Typ dort entfällt, `Interval.tool` und alle `tool`-Parameter werden `string`, `TOOLS` entfällt
- Modify: `src/tools/notes/core/instrument.ts` (re-exportiert `Naming`, `noteLabel` aus `shared/note-names.ts`); Notes-Importe von `practice` auf `../../../shell/practice`; Notes nutzt ab hier die Schlüssel `notes.karten`, `notes.drill`, `notes.weak`, `notes.other` (Tests entsprechend)
- Test: `src/shell/router.test.ts`, `src/shell/practice.test.ts`

**Interfaces (Produces, von allen späteren Tasks genutzt):**

```ts
// src/shell/types.ts
export type Lang = "de" | "en";
export type Theme = "system" | "light" | "dark";
export type { Naming } from "../shared/note-names";           // "en" | "de" | "solfege"
export type { Interval, Clock, Practice } from "./practice"; // Interval.tool ist jetzt string: "<toolId>.<area>" | "shell"
export type SharedSettings = { lang: Lang; theme: Theme; naming: Naming; tracker: { auto: boolean; collapsed: boolean }; persistAsked: boolean };
export type Shared = { settings: SharedSettings; practice: Practice; lastExport: number | null; migrated: Record<string, number> };
export type Whole = { version: 1; shared: Shared; tools: Record<string, unknown> };

export type RowWriter = {
  add(store: string, row: object, onKey?: (key: number) => void): void;
  put(store: string, row: object & { id: number }): void;
  delete(store: string, key: number): void;
};
export type IdbAdapter<S> = {
  stores: { name: string; indexes: string[] }[];   // angelegt als "<toolId>.<name>", keyPath "id", autoIncrement
  kv(state: S): Record<string, unknown>;           // gespeichert unter "<toolId>.<key>"
  load(kv: Record<string, unknown>, rows: Record<string, any[]>): S | null; // null: Tool hat noch keine Daten
  write(state: S, w: RowWriter): boolean;          // nur Geändertes; true wenn etwas geschrieben wurde
  forget(): void;                                  // nach replaceAll: nichts gilt mehr als gespeichert
};
export type ToolData<S> = {
  defaults(): S;
  normalize(raw: unknown): S | { error: string };  // unvertrauenswürdig: gespeichert, Import, Fallback
  serialize(state: S): unknown;                    // JSON-fähig, kompakt (Export, localStorage)
  growth?(state: S, from: number): number;         // Zeichen seit `from`, für die Speicher-Prognose
  idb: IdbAdapter<S>;
};
export type LegacyEnv = { idb?: IDBFactory; ls: Storage; now: number };
export type LegacyResult<S> = { state: S; shared: Partial<Pick<Shared, "settings" | "practice" | "lastExport">> };
export type Legacy<S> = {
  id: string;                                                        // Marke: shared.migrated[id]
  read(env: LegacyEnv): Promise<LegacyResult<S> | { error: string } | null>; // null: nichts vorhanden
  fromExport(json: unknown): LegacyResult<S> | null;                 // null: kein Export dieses Formats
};
export type ToolCtx<S> = {
  shared: Shared;
  state: S;
  save(): boolean;
  notice(msg: string): void;
  ping(): void;
  pauseTracking(): void;
  onLocale(): void;
  storage: "indexeddb" | "localStorage";
};
export type Page<S = any> = (root: HTMLElement, app: ToolCtx<S>, arg?: string) => (() => void) | void;
export type Tool<S = any> = {
  id: string;                                          // "notes"; nur [a-z]
  text(): { name: string; blurb: string };             // in aktueller Sprache
  icon: string;                                        // SVG-Markup
  routes: Record<string, Page<S>>;                     // "" = Tool-Start; Schlüssel ohne führenden "/"
  area(route: string): string;                         // Übungszeit-Bereich, z. B. "drill"; sonst "other"
  data: ToolData<S>;
  summary?(state: S, shared: Shared): string;          // eine Zeile für die Kachel
  setLocale?(lang: Lang, naming: Naming): void;
  onState?(state: S): void;                            // nach Laden/Übernahme/Import (Notes: setGuitarScale)
  legacy?: Legacy<S>[];
};

// src/shell/router.ts
export type ShellRoute = "home" | "zeit" | "daten";
export type Resolved =
  | { kind: "shell"; route: ShellRoute; area: "shell" }
  | { kind: "tool"; tool: Tool; page: Page; arg?: string; area: string }   // area = "<toolId>.<area>"
  | { kind: "redirect"; to: string };
export function resolve(hash: string, tools: Tool[], standalone: boolean): Resolved;
```

`test-tool.ts` exportiert `testTool(): Tool<{ n: number; rows: number[] }>` mit Routen `""` und `"b"`, `area` `"b"` → `"b"`, sonst `"other"`, einem Zeilen-Store `"rows"` (Index `"ts"`), und `legacy` mit Id `"old-test"` (liest Schlüssel `old-test` aus localStorage).

- [ ] **Step 1: Failing tests** in `router.test.ts`:
  - `"#/"` → `{kind:"shell", route:"home"}`; `"#/zeit"`, `"#/daten"` entsprechend.
  - `"#/test"` → Tool-Start, `area: "test.other"`; `"#/test/b"` → `area: "test.b"`.
  - Unbekannt (`"#/nope"`, `"#/test/x"`, `""`) → `{kind:"redirect", to:"#/"}`.
  - `standalone: true`: `"#/"` → `{kind:"redirect", to:"#/test"}`; `"#/zeit"` und `"#/daten"` bleiben erreichbar.
  - Unterrouten mit Schrägstrich (`"fortschritt/zeit"`-artig): `"#/test/b/c"` trifft Route `"b/c"`, wenn registriert.
- [ ] **Step 2:** `npx vitest run src/shell/router.test.ts` → FAIL (Modul fehlt).
- [ ] **Step 3:** Implementieren. `note-names.ts` übernimmt `Naming`, `NAMES`, `noteLabel` aus `instrument.ts` unverändert.
- [ ] **Step 4:** Test grün, ganze Suite grün, tsc grün.
- [ ] **Step 5: Commit** `feat(shell): tool contract and router`

---

### Task 4: Übungszeit, Datensatz und Persistenz der Shell

**Files:**
- Create: `src/shell/whole.ts`, `src/shell/db.ts`, `src/shell/persist.ts`
- Modify: `src/shell/practice.ts` (`byTool`, Log-Normalisierung)
- Test: `src/shell/practice.test.ts`, `src/shell/whole.test.ts`, `src/shell/db.test.ts`, `src/shell/persist.test.ts`

**Interfaces:**
- Consumes: `types.ts` (Task 3).
- Produces:
  - `practice.ts`: `totalsByTool(log, from, to): Record<string, number>`; neu `byTool(totals): Record<string, number>` (summiert nach Präfix vor dem Punkt).
  - `whole.ts`: `STORAGE_KEY = "inlay-sessions.v1"`, `STORAGE_LIMIT = 5_000_000`, `defaultWhole(tools): Whole`, `normalizeWhole(raw, tools): Whole | { error: string }`, `serializeWhole(w, tools): string`, `loadWhole(ls, tools, now): Whole` (korrupt → Sicherung `inlay-sessions.v1.corrupt-<now>`, dann Default), `exportJson(w, tools): string`, `parseImport(text, tools): Whole | { error: string }`, `preferredLang`, `browserLanguages` (aus Notes' `store.ts` hierher verschoben).
  - `db.ts`: `DB_NAME = "inlay-sessions"`, `DB_VERSION = 1`; `class ShellDb { static open(f: IDBFactory, tools: Tool[], name?): Promise<ShellDb>; load(): Promise<Whole | null>; save(w: Whole): Promise<boolean>; replaceAll(w: Whole): Promise<void>; stats(): Promise<{ stores: Record<string, number>; version: number }>; close(): void }`.
  - `persist.ts`: `openPersistence(env: { idb?: IDBFactory; ls: Storage; now: number; tools: Tool[] }): Promise<{ kind: "indexeddb"; db: ShellDb; whole: Whole } | { kind: "localStorage"; db: null; whole: Whole; error?: string }>`, `requestPersistence(storage, shared): Promise<boolean>`.

Verhalten `ShellDb`:
- Stores `state` (keyPath `key`), `practice` (keyPath `id`, autoIncrement, Indizes `start`, `tool`), plus je Tool-Store `"<id>.<name>"`.
- Upgrade legt fehlende Stores an. Fehlt nach dem Öffnen ein deklarierter Store, wirft `open` `Error("ShellDb: store <name> missing – bump DB_VERSION")`.
- `save` schreibt in **einer** Transaktion über alle Stores: Shared-kv (`shell.settings`, `shell.clocks`, `shell.lastExport`, `shell.migrated`), Practice-Diff (Logik aus Notes' `db.ts` `write`, Phasen-Teil), dann je Tool `adapter.kv` unter `"<id>.<key>"` und `adapter.write(state, writer)`. Der Writer präfixt Store-Namen. Gleiche Warteschlange wie heute (nie verschachtelt).
- `load` gibt `null` zurück, wenn `shell.settings` fehlt. Tools, deren `adapter.load` `null` liefert, bekommen `defaults()`.

- [ ] **Step 1: Failing tests:**
  - `practice.test.ts`: neu `byTool` summiert `notes.drill` + `notes.karten` zu `notes`.
  - `whole.test.ts`:
    - `normalizeWhole` füllt fehlende Felder Feld für Feld;
    - verwirft Log-Einträge mit ungültigem `tool` (Regex `^([a-z]+\.[a-z]+|shell)$`);
    - unbekannte Tool-Ids in `tools` bleiben unverändert erhalten (Daten eines später entfernten Tools gehen nicht verloren);
    - `loadWhole` mit kaputtem JSON legt `inlay-sessions.v1.corrupt-<now>` an und liefert Default.
  - `db.test.ts` (fake-indexeddb, `testTool`):
    - Round-Trip `save` → neues `open` → `load` gleich;
    - zweites `save` ohne Änderung → `false`;
    - gelöschter Log-Eintrag verschwindet aus dem Store;
    - `replaceAll` leert alle Stores;
    - fehlender Store → Fehlermeldung mit „bump DB_VERSION“.
  - `persist.test.ts`:
    - ohne `idb` → `localStorage` mit `inlay-sessions.v1`;
    - `idb`, dessen `open` wirft → `localStorage` + `error`;
    - `requestPersistence` fragt einmal und setzt `persistAsked`.
- [ ] **Step 2:** Tests laufen → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Ganze Suite, tsc grün.
- [ ] **Step 5: Commit** `feat(shell): whole-state model and persistence`

---

### Task 5: Shell-Boot, Tracker, Sprache, Theme

**Files:**
- Create: `src/shell/boot.ts`, `src/shell/i18n.ts`
- Move (`git mv` aus `tools/notes/ui/`): `tracker.ts`, `theme.ts`, `notice.ts`, `skeleton.ts`, `pwa.ts`, `storage-probe.ts`, `practice-view.ts` → `src/shell/`; `icons.ts`, `fmt.ts`, `styles.css` (aus `tools/notes/`) → `src/shared/`; samt Tests.
- Test: `src/shell/boot.test.ts`

**Interfaces:**
- Consumes: Tasks 3–4.
- Produces:
  - `boot(tools: Tool[], opts: { standalone: boolean; pwa: boolean }): Promise<void>`;
  - `shell/i18n.ts`: `setLocale(lang, naming)` (ruft auch `tool.setLocale` aller Tools), `t()`, `LANG_NAMES`, `NAMING_NAMES`, `Dict` mit `de`/`en`. Übernimmt aus Notes' i18n: `saveError`, `takenOver`, `tracker.*`, `back`, Theme- und Sprach-Labels.
  - `mountTracker(ctx: { shared: Shared; save(): boolean }, area: () => string)`;
  - `applyTheme(theme)`.

`boot` übernimmt NoteLearners `main.ts`-Verhalten:
- Debounce 250 ms,
- `pagehide`/`visibilitychange` flush,
- Banner `role="alert"`,
- Tab-Sync über `BroadcastChannel("inlay-sessions")` bzw. `storage`-Event auf `inlay-sessions.v1`,
- „takenOver“-Hinweis,
- `requestPersistence` nach dem ersten Rendern,
- `registerPwa()` nur bei `opts.pwa`.

Pro Route baut es den `ToolCtx` (`state` = `whole.tools[tool.id]`) und gibt beim Routenwechsel die Übungszeit an `tracker.route(area)`. Shell-Seiten bekommen vorerst Platzhalter (Task 6).

- [ ] **Step 1: Failing tests** `boot.test.ts` (happy-dom, fake-indexeddb, `testTool`):
  - `"#/test/b"` rendert Route `b` und meldet Bereich `"test.b"` an den Tracker;
  - unbekannte Route → `#/`;
  - `standalone` → `#/` wird `#/test`;
  - `save()` schreibt nach 250 ms gebündelt einmal;
  - eine Nachricht auf `BroadcastChannel("inlay-sessions")` lädt neu und zeigt „takenOver“;
  - es wird **nie** auf `BroadcastChannel("notelearner")` gesendet (Spy auf Konstruktor-Namen);
  - Speicherfehler → Banner sichtbar.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren; verschobene Tests (`tracker`, `pwa`, `skeleton`, `storage-probe`) an neue Pfade und `Shared` anpassen. Probe-Schlüssel `inlay-sessions.probe`.
- [ ] **Step 4:** Suite, tsc grün.
- [ ] **Step 5: Commit** `feat(shell): boot, routing render, tab sync, tracker`

---

### Task 6: Shell-Seiten und Logo

**Files:**
- Create: `src/shell/home.ts`, `src/shell/logo.ts`, `src/shell/inlay-mark.svg`
- Move: `tools/notes/ui/data.ts` → `src/shell/data-page.ts`, `practicePage` aus `tools/notes/ui/progress.ts` → `src/shell/practice-page.ts`, `tools/notes/core/storage-stats.ts` → `src/shell/storage-stats.ts`, samt Tests
- Modify: `public/sw.js` (`CACHE = "inlay-sessions-v1"`, Aufräumen nur `inlay-sessions-*`), `public/manifest.webmanifest` (`name`/`short_name` „Inlay Sessions“, `description` = Claim), `scripts/make-icons.mjs` (rendert aus `inlay-mark.svg`), `public/icons/*` (neu gerendert)
- Test: `src/shell/home.test.ts`, verschobene `data`-/`practice-page`-/`pwa`-Tests

**Interfaces:**
- Consumes: Tasks 3–5.
- Produces: Shell-Seiten `homePage`, `practicePage`, `dataPage` mit Signatur `(root, ctx: { whole: Whole; tools: Tool[]; save(): boolean; replace(w: Whole): Promise<boolean>; notice(msg: string): void }) => cleanup`, in `boot` für `home`/`zeit`/`daten` verdrahtet. `storageBreakdown(w, tools): { total; practice; byTool: Record<string, number>; rest }`, `daysLeft(w, tools, now, limit): number | null` (Wachstum aus `practice`-Log + `tool.data.growth`).

Inhalte (siehe Spec, Skizze „Startseite der Shell“):
- **Start:**
  - Zeichen + „Inlay Sessions“ + Claim;
  - Auswahl Sprache, Design, Notennamen (ändern `shared.settings`, rufen `setLocale`/`applyTheme`, rendern neu);
  - eine Kachel pro Tool mit `icon`, `text().name`, `text().blurb`, `summary?.()`, Tastenkürzel 1…n;
  - „Diese Woche“ (Summe der Übungszeit, letzte 7 Tage) mit Links `#/zeit` und `#/daten`;
  - Backup-Hinweis nach 14 Tagen (wie heute);
  - Speicher-Warnung (wie heute).
- **Zeit:** NoteLearners Übungszeit-Seite; Aufteilung nach Tool (Name aus `text().name`) und darunter nach Bereich; `shell` heißt „Inlay Sessions“.
- **Daten:**
  - Export des ganzen `Whole`;
  - Import über `parseImport` mit Rückfrage;
  - Speicheraufteilung nach Tool + Übungszeit;
  - Persistenz-Status.
- **Zeichen:** Perlmutt-Punkt (Kreis) im `--accent` auf Graphit; Favicon folgt dem Theme wie heute.

- [ ] **Step 1: Failing tests** `home.test.ts`:
  - zeigt „Inlay Sessions“ und den Claim in `de` **und** `en` unverändert englisch;
  - eine Kachel je Tool mit Link `#/<id>`;
  - Taste `1` öffnet `#/test`;
  - Sprachwechsel ändert `shared.settings.lang` und ruft `save`;
  - Backup-Hinweis erscheint bei `lastExport` älter als 14 Tage und Daten vorhanden.
  - Verschobene `data`/`practice-page`-Tests auf `Whole` + `testTool` umstellen; neu: Zeit-Seite gruppiert `test.b` + `test.other` unter dem Tool-Namen.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren; Icons mit `node scripts/make-icons.mjs` neu rendern.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat(shell): start, practice time and data pages, Inlay mark`

---

### Task 7: Inlay Notes als Tool

**Files:**
- Create: `src/tools/notes/tool.ts`, `src/tools/notes/data.ts`
- Modify: `src/tools/notes/core/store.ts` (Settings ohne `lang`, `theme`, `naming`, `tracker`, `persistAsked`; `NotesState = { settings: NotesSettings; unlocked; cards }`), `src/tools/notes/ui/*` (Typ `App` → `ToolCtx<NotesState>`, `app.state.practice` → `app.shared.practice`, `app.state.lastExport` → `app.shared.lastExport`, `app.state.settings.lang/theme/naming/tracker` → `app.shared.settings.…`, Links `#/drill` → `#/notes/drill` usw.), `src/tools/notes/ui/home.ts` (ohne Sprache/Design/Notennamen/Export; Link „← Inlay Sessions“ zu `#/`), `src/tools/notes/ui/progress.ts` (Tabs „Zeit“/„Daten“ verlinken `#/zeit`/`#/daten`), `src/tools/notes/ui/i18n.ts` (an die Shell verschobene Schlüssel entfernen; `setLocale(lang, naming)`)
- Delete: `src/tools/notes/main.ts`, `src/tools/notes/core/persist.ts`; `src/tools/notes/core/db.ts` → `git mv` zu `legacy-db.ts` (Task 8)
- Test: `src/tools/notes/data.test.ts`, alle Notes-Tests

**Interfaces:**
- Consumes: Tasks 3–6.
- Produces:
  - `notesTool: Tool<NotesState>` mit `id: "notes"`, `text()` → `{ name: "Inlay Notes", blurb: <bisherige Tagline aus i18n> }`;
  - Routen `""`, `drill`, `karten`, `weak`, `fortschritt`, `fortschritt/gitarre`;
  - `area`: `karten`/`drill`/`weak` → gleichnamig, sonst `"other"`;
  - `summary` → „x / y frei“ wie heute auf der Startseite;
  - `onState` → `setGuitarScale(state.settings.targetMs)`;
  - `data.idb.stores = [{ name: "attempts", indexes: ["cardId", "ts"] }]`;
  - `data.idb.kv` → `settings`, `unlocked`, `cardMeta`.
  - `data.idb.write` enthält den Versuchs-Diff aus NoteLearners `db.ts` `write` (inkl. Korrektur des letzten Versuchs per `put`).
  - `data.serialize`/`normalize` nutzen die kompakte Versuchsform `[ts, ms, correct, flags]` wie `serialize` heute.
  - `data.growth` → Zeichen der Versuche seit `from`.

- [ ] **Step 1: Failing tests** `data.test.ts` (fake-indexeddb über `ShellDb` mit `[notesTool]`):
  - Versuche Round-Trip;
  - Korrektur des letzten Versuchs ersetzt die Zeile statt eine anzuhängen;
  - `normalize` repariert untaugliche Felder wie `normalizeState` heute;
  - `serialize` → `normalize` verlustfrei.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren und alle Notes-Seiten + Tests auf `ToolCtx` umstellen. Tests bauen ihren Kontext über einen Helfer `notesCtx(state?, shared?)` in `core/testutil.ts`.
- [ ] **Step 4:** Volle Suite: Anzahl der Tests ≥ vor Task 7 (`npx vitest run --reporter=dot` vorher/nachher zählen); tsc, build grün.
- [ ] **Step 5: Commit** `feat(notes): NoteLearner as the Inlay Notes tool`

---

### Task 8: Übernahme der NoteLearner-Daten

**Files:**
- Create: `src/shell/legacy.ts`, `src/tools/notes/legacy.ts`
- Modify: `src/tools/notes/legacy-db.ts` (nur `open` mit Existenzprüfung + `load` behalten; `save`, `write`, `replaceAll`, `replace`, `migrateFrom`, `stats`, `track`-Schreibpfade löschen), `src/shell/boot.ts` (ruft `runLegacyImports` vor dem ersten Rendern), `src/shell/whole.ts` (`parseImport` fragt `tool.legacy[].fromExport`, bevor es `{ error }` liefert), `src/tools/notes/tool.ts` (`legacy: [notelearnerLegacy]`)
- Test: `src/shell/legacy.test.ts`, `src/tools/notes/legacy.test.ts`

**Interfaces:**
- Consumes: Tasks 3–7.
- Produces:
  - `runLegacyImports(env: LegacyEnv, tools: Tool[], whole: Whole, replace: (w: Whole) => Promise<boolean>): Promise<{ imported: string[]; failed: string[] }>`. `boot` übergibt seine `replace`-Funktion (IDB: `ShellDb.replaceAll` in try/catch → `true`/`false`; localStorage: Schreiben von `inlay-sessions.v1` → `true`/`false`).
  - `notelearnerLegacy: Legacy<NotesState>` mit `id: "notelearner"`.
  - `splitAppState(old: AppState): LegacyResult<NotesState>`: Shared-Felder heraus; Log-Einträge `karten|drill|weak|other` → `notes.<tool>`; IDs entfernt.

Ablauf `runLegacyImports`, je Tool je `legacy`:
1. Marke gesetzt → überspringen.
2. `read()` → `null`: Marke setzen. `{ error }`: Marke setzen, in `failed` melden.
3. Ergebnis: nur wenn `whole.tools[id]` noch Default ist (Tool ohne eigene Daten) → `whole.tools[id] = state`, Shared-Felder übernehmen (Log anhängen), Marke `now`, dann **ein** `replace` (Leeren + Schreiben, daher idempotent).
4. Schlägt `replace` fehl → Marke zurücknehmen, `failed`.

`boot` zeigt nach `imported` einmal den Hinweis `t().legacyImported` („Dein Fortschritt aus NoteLearner wurde übernommen.“ / „Your NoteLearner progress was carried over.“) und nach `failed` `t().legacyFailed`.

`notelearnerLegacy.read`:
- IDB: `indexedDB.open("notelearner")` ohne Version. In `onupgradeneeded` mit `oldVersion === 0` → `transaction.abort()` (DB existiert nicht, wird so nicht angelegt) → weiter mit localStorage. Sonst schließen und `LegacyDb.open(f, "notelearner")` → `load()`.
- localStorage: `JSON.parse(ls.getItem("notelearner.v1"))` → `normalizeState` (**nicht** `loadState`); Fehler → `{ error }`.
- IDB hat Vorrang, wenn beide Daten haben (wie NoteLearner selbst).

- [ ] **Step 1: Failing tests:**
  - `legacy.test.ts` (Notes):
    - alte IDB mit Versuchen und Log → `splitAppState` liefert gleiche Versuchszahl;
    - Log-Tools `notes.*`;
    - Gesamtzeit (`unionMs`) vorher = nachher;
    - nur `notelearner.v1` in localStorage → übernommen;
    - nichts vorhanden → `null` **und** `indexedDB.databases()` (fake-indexeddb) listet kein `notelearner`;
    - **alte Speicher bleiben unverändert:** IDB-Inhalt aller drei alten Stores und alle localStorage-Schlüssel vor/nach gleich, kein `notelearner.v1.corrupt-*`;
    - **imports an old NoteLearner export:** `fromExport(JSON.parse(exportJson(oldState)))` liefert Daten.
  - `legacy.test.ts` (Shell, `testTool`):
    - Marke verhindert zweiten Lauf;
    - Tool mit eigenen Daten wird nicht überschrieben (Marke trotzdem gesetzt);
    - **save failure leaves no marker:** `replace` → `false` → `migrated` ohne Eintrag, `failed` enthält Id;
    - **import twice gives same row counts:** zwei Läufe auf zwei frisch geöffneten `ShellDb` derselben Factory ohne Marke → Zeilenzahl gleich;
    - **localStorage fallback:** Persistenz `localStorage`, Übernahme landet in `inlay-sessions.v1`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat: carry NoteLearner progress over once on first start`

---

### Task 9: Einstiege, Grenzen, CI, Doku, Abnahme

**Files:**
- Modify: `src/entries/toolkit.ts` (`boot([notesTool], { standalone: false, pwa: true })`), `src/entries/notes.ts` (`boot([notesTool], { standalone: true, pwa: false })`), `index.html`/`notes.html` (`<title>` „Inlay Sessions“ / „Inlay Notes“, `lang="en"` wird zur Laufzeit gesetzt wie heute), `.github/workflows/pages.yml` (unverändert bis auf Kommentar), `README.md`, `AGENTS.md` (Shell, Tool-Vertrag, Speichernamen, alte Namen nur lesen, neues Tool = Ordner + Registry-Eintrag)
- Create: `src/shell/boundary.test.ts`

- [ ] **Step 1: Failing test** `boundary.test.ts`: liest alle Dateien unter `src/shell/` (ohne `*.test.ts`) und `src/shared/` per `import.meta.glob("…", { query: "?raw", eager: true })` und erwartet, dass keine `tools/` importiert.
- [ ] **Step 2:** FAIL, falls eine Grenze verletzt ist; sonst Grenze absichtlich brechen, Test rot sehen, zurücknehmen.
- [ ] **Step 3:** Einstiege umstellen, Doku schreiben.
- [ ] **Step 4:** `npm test`, `npx tsc --noEmit -p .`, `npm run build` grün.
- [ ] **Step 5: Browser-Abnahme:**
  - `dist/index.html` und `dist/notes.html` per `file://`, beide Themes;
  - Start → Notes → Drill → Zeit → Daten;
  - Export/Import;
  - Gitarren-Eingabe mit Fake-Mikrofon (Chromium-Flags aus `AGENTS.md`).
  - Übernahme manuell: `npm run dev` auf `localhost` mit einer per altem NoteLearner (`C:/dev/git/NoteLearner`, `npm run dev`, gleicher Port) angelegten Datenbank → Toolkit starten → Fortschritt da, Hinweis einmal.
- [ ] **Step 6: Commit** `feat: Inlay Sessions toolkit and standalone Inlay Notes`
- [ ] **Step 7:** Nutzer fragen: GitHub-Repo `marxd262/inlay-sessions` anlegen (oder legt er es an), `origin` setzen, Pages-Quelle „GitHub Actions“, pushen. Nichts davon ohne Zustimmung.
