# Rahmen-Ausbau – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Daten, Gitarre und Übungszeit mit Log gehören dem Rahmen (Seite „Allgemein“). Die Startseite zeigt Kennzahlen, Woche und Jahr. Notes' Fortschritt zeigt nur noch Noten und Notes-Übungszeit.

**Architecture:** Der Audio-Eingang und das Griffbrett werden gemeinsame Bausteine (`src/shared/`), die Geräte-Einstellung wird `shared.settings.input`. Die Shell bekommt vier „Allgemein“-Seiten mit gemeinsamer Reiterleiste und einen reinen Rechenbaustein für Übungszeit-Kennzahlen. Daraus speisen sich Startseite, „Allgemein“ und die Notes-Ansicht. Werkzeuge bekommen die Notes-Ansicht über `ToolCtx.practiceView`, ohne Shell-Code zu importieren.

**Tech Stack:** TypeScript strict, Vite 8, Vitest 5 + happy-dom + fake-indexeddb. Keine neuen Abhängigkeiten.

**Spec:** `docs/superpowers/specs/2026-12-01-rahmen-ausbau-design.md`

## Global Constraints

- Alles per `file://`, kein Framework, keine neuen Abhängigkeiten.
- Shell und `src/shared/` importieren nie aus `src/tools/` (`src/shell/boundary.test.ts`).
- Jeder sichtbare Text de + en über i18n.
- Tokens aus `src/shared/styles.css`, Graphit + ein Akzent, Farbe für Daten, hell und dunkel jeweils ausdrücklich.
- Datenformat bleibt `Whole` Version 1, Normalisierung Feld für Feld; nichts vom Fortschritt geht verloren.
- Vitest aus `C:/dev/git/inlay-sessions` (großes C:). Eine Aufgabe ist fertig, wenn `npm test`, `npx tsc --noEmit -p .` und `npm run build` grün sind.
- Werte aus der Spezifikation:
  - Serie ab **1 Minute** pro Tag; ohne Übung heute zählt sie bis gestern.
  - Jahresstufen: **0 / <15 / <30 / <60 / ≥60** Minuten.
  - Jahr = **53 Wochen**, Zeilen **Mo–So**.
  - Woche = **letzte 7 Tage bis heute**.
- Arbeit auf Zweig `frame-extension`, nicht auf `main`.

## Review Focus

1. **Leeres Log** (frischer Start): Startseite, „Allgemein“ und Notes-Übungszeit zeigen 0 min, Serie 0, leeres Jahr, keine Legende, und keine Fehler. → Task 3 Test „empty log“, Task 6 Test „fresh start page“.
2. **Großes Log** (Jahre täglicher Übung, ~20 000 Einträge): Die Startseite rechnet in einem Durchgang und bleibt flüssig. → Task 3 Test „20 000 entries in under 300 ms“.
3. **Unbekannter Werkzeug-Schlüssel im Log** (Backup einer späteren Version, z. B. `bends.hold`): Er erscheint mit neutraler Farbe und seinem Schlüssel als Namen statt einen Fehler zu werfen. → Task 3 Test „unknown tool key“.
4. **Einzelversion `notes.html`:** „Allgemein“ ist über `#/` erreichbar, „← Start“ führt dorthin, die Gitarren-Seite funktioniert. → Task 8 Browser-Abnahme und Task 4 Router-Test.
5. **Sprachwechsel** auf der Startseite: Reiter und Texte von „Allgemein“ und Notes-Übungszeit erscheinen in der neuen Sprache. → Task 4 Test „tabs follow the language“.

---

## Dateistruktur (Änderungen)

```
src/shared/audio/         input.ts, open-saved.ts, pitch.ts, note-tracker.ts, test-signals.ts (+ Tests)   ← aus tools/notes/audio
src/shared/instrument.ts  (+ Test)                                                                  ← aus tools/notes/core
src/shared/gate-meter.ts, fretboard.ts (+ Tests)                                                    ← aus tools/notes/ui
src/shared/note-names.ts  + setNaming/label
src/shell/practice-stats.ts   Kennzahlen, Serie, Woche, Jahr, Werkzeugfarben (rein)
src/shell/general.ts          Kopf und Reiter von „Allgemein“
src/shell/log-page.ts         Log (aus practice-page.ts herausgelöst)
src/shell/guitar-page.ts      Gitarren-Seite (aus tools/notes/ui/guitar-test.ts)
src/shell/home.ts, practice-page.ts, data-page.ts, router.ts, boot.ts, types.ts, whole.ts, db.ts, i18n.ts
src/tools/notes/ui/progress.ts, i18n.ts, guitar-input.ts, session.ts, drill.ts, home.ts; tools/notes/tool.ts, legacy.ts, core/store.ts, app.ts
```

---

### Task 1: Gemeinsame Audio- und Griffbrett-Bausteine

**Files:**
- Move (`git mv`, mit Tests):
  - `tools/notes/audio/{input,open-saved,pitch,note-tracker,test-signals}.ts` → `src/shared/audio/`
  - `tools/notes/core/instrument.ts` → `src/shared/instrument.ts`
  - `tools/notes/ui/{gate-meter,fretboard}.ts` → `src/shared/`
- Modify: `src/shared/note-names.ts`, `src/shared/fretboard.ts`, `src/shell/i18n.ts` (Text `fretboard`), `src/tools/notes/ui/i18n.ts` (`label`, `currentNaming` delegieren), alle Importe in Notes.

**Interfaces:**
- Produces:
  - `shared/note-names.ts`: `setNaming(n: Naming): void`, `currentNaming(): Naming`, `label(pc: number, pref: "sharp" | "flat"): string` (nutzt die gesetzte Schreibweise).
  - Shell-`setLocale` ruft `setNaming`.
  - `shared/fretboard.ts`: `renderFretboard`, `stringName` mit unveränderter Signatur, Texte aus `shared/note-names` + Shell-`t().fretboard`.

- [ ] **Step 1:** Branch `frame-extension` anlegen. Dateien verschieben, Importe per Skript nachziehen; Bash-Heredocs nicht mit Escapes verwenden, Skripte als Datei schreiben.
- [ ] **Step 2: Failing test** `src/shared/note-names.test.ts`: `setNaming("de"); expect(label(11, "sharp")).toBe("H"); setNaming("solfege"); expect(label(0, "sharp")).toBe("Do")`.
- [ ] **Step 3:** Implementieren. Notes' `label`/`currentNaming` re-exportieren aus `shared/note-names`, Notes' `setLocale` ruft `setNaming`.
- [ ] **Step 4:** Suite, tsc, build grün; `boundary.test.ts` grün (shared importiert nichts aus tools).
- [ ] **Step 5: Commit** `refactor: audio input, instrument, gate meter and fretboard become shared`

---

### Task 2: Gemeinsame Geräte-Einstellung

**Files:**
- Modify: `src/shell/types.ts` (`SharedSettings.input`, `Tool.liftShared`), `src/shell/whole.ts` (`normalizeSettings`, `normalizeWhole`), `src/shell/db.ts` (`load`), `src/tools/notes/core/store.ts` (Feld `input` entfällt), `src/tools/notes/tool.ts` (`liftShared`), `src/tools/notes/legacy.ts` (`splitAppState`), `src/tools/notes/ui/guitar-input.ts`, `src/tools/notes/ui/guitar-test.ts` (vorläufig `app.shared.settings.input`)
- Test: `src/shell/whole.test.ts`, `src/shell/db.test.ts`, `src/tools/notes/data.test.ts`, `src/tools/notes/legacy.test.ts`

**Interfaces:**
- Produces:
  - `SharedSettings.input: { deviceId: string | null; deviceLabel: string | null; channel: number; gateDb: number }`, normalisiert wie Notes heute: Kanal ganzzahlig 1–32 (sonst 1), `gateDb` gerundet −80…−10 (sonst −50).
  - `Tool.liftShared?(raw: unknown): Partial<SharedSettings>`. `raw` ist der gespeicherte Werkzeug-Teil: serialisiert (localStorage, Import) oder die kv-Werte aus IndexedDB (`{ settings, unlocked, cardMeta }`). Notes liefert `{ input: raw.settings.input }`, wenn vorhanden.
  - Die Shell hebt nur, wenn im **rohen** gemeinsamen Teil `settings.input` fehlt; das Ergebnis läuft durch `normalizeSettings`.

- [ ] **Step 1: Failing tests:**
  - whole: `normalizeWhole` mit `tools.test` und einem Test-Tool mit `liftShared` übernimmt `input`; ein vorhandenes `shared.settings.input` bleibt unverändert; ungültiger Kanal 99 → 1, `gateDb` −200 → −80.
  - db: IndexedDB-Daten mit `test.settings.input` und `shell.settings` ohne `input` → `load()` liefert das gehobene `input`.
  - notes: Notes' Teil enthält kein `input` mehr (`defaultState().settings.input` ist `undefined`); `splitAppState` legt `input` in `shared.settings`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren; Notes' Gitarren-Code liest `app.shared.settings.input`.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat: the guitar input setting is shared by all tools`

---

### Task 3: Übungszeit-Kennzahlen (rein)

**Files:**
- Create: `src/shell/practice-stats.ts`, `src/shell/practice-stats.test.ts`
- Modify: `src/shared/styles.css` (`--tool-1 … --tool-6`, hell und dunkel; `--tool-1` = Akzentblau)

**Interfaces:**
- Produces:
  - `periodTotals(log: Interval[], now: number, match?: (key: string) => boolean): { today: number; d7: number; d30: number; all: number }` (ms).
    - Fenster: heute ab Mitternacht; 7 bzw. 30 Tage ab Mitternacht des 7./30. Tages zurück (wie `lastDays`); alles.
    - Überschneidungen zählen einmal (`unionMs`).
  - `streak(log: Interval[], now: number): number`: Tage am Stück mit ≥ 60 000 ms; ohne Übung heute zählt sie bis gestern.
  - `yearCells(log: Interval[], now: number): { weeks: { day: number; ms: number; level: 0 | 1 | 2 | 3 | 4; future: boolean }[][]; days: number; longest: number }`.
    - 53 Wochen, jede Woche Mo–So; `day` = lokaler Tagesbeginn.
    - Stufen: 0 = 0 ms, 1 < 15 min, 2 < 30 min, 3 < 60 min, 4 ≥ 60 min.
    - `days`/`longest` = geübte Tage und längste Serie im Zeitraum.
  - `toolColor(tools: Tool[], key: string): string`: `key` ist eine Werkzeug-id (`notes`) oder ein Log-Schlüssel (`notes.drill`, es zählt der Teil vor dem Punkt). Werkzeug an Stelle i → `var(--tool-${i+1})`, `shell` und Unbekanntes → `var(--tool-other)`.
  - `weekByTool(log: Interval[], now: number): { from: number; byTool: Record<string, number> }[]` (7 Einträge, Werkzeug-id bzw. `shell` als Schlüssel).

- [ ] **Step 1: Failing tests:**
  - **gleiche Zahlen:** `periodTotals` ergibt dieselben Werte wie die heutige Berechnung auf `#/zeit` (`sumMs(totalsByTool(...))`) für ein gemischtes Log.
  - **Serie:**
    - 3 Tage hintereinander inkl. heute → 3;
    - dieselben 3 Tage bis gestern, heute nichts → 3;
    - Lücke vorgestern → 1;
    - 59 s heute zählt nicht;
    - **empty log** → 0.
  - **Jahr:**
    - 53 × 7 Zellen, Zellen nach `now` mit `future: true`;
    - Stufen an 0 / 14:59 / 15:00 / 59:59 / 60:00 Minuten → 0/1/2/3/4;
    - ein Eintrag 23:30–00:30 zählt je 30 min für beide Tage;
    - Sommerzeit-Ende (Sonntag, 26. Oktober 2025) verschiebt keinen Tag;
    - `days`/`longest` stimmen.
  - **unknown tool key:** `toolColor([testTool], "bends.hold")` → `var(--tool-other)`; `weekByTool` zählt ihn unter `bends`.
  - **20 000 entries in under 300 ms:** `yearCells` + `periodTotals` + `streak` über 20 000 Einträge (5 Jahre) < 300 ms.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren. Das Log einmal nach Tag bündeln (Map Tagesbeginn → ms, mit `unionMs` pro Tag), daraus Serie und Jahr.
- [ ] **Step 4:** Suite grün.
- [ ] **Step 5: Commit** `feat(shell): practice statistics for days, weeks, streak and year`

---

### Task 4: Seite „Allgemein“: Routen, Reiter, Übungszeit, Log, Daten

**Files:**
- Create: `src/shell/general.ts`, `src/shell/log-page.ts`, `src/shell/log-page.test.ts`
- Modify:
  - `src/shell/router.ts` (`ShellRoute` + `"log" | "gitarre"`),
  - `src/shell/boot.ts` (Seiten-Tabelle; `gitarre` vorläufig ein Platzhalter bis Task 5),
  - `src/shell/practice-page.ts` (Liste entfernt, Werkzeugfarben, Kennzahlen aus `periodTotals`),
  - `src/shell/data-page.ts` (Kopf aus `general.ts`),
  - `src/shell/i18n.ts`
- Move: die Bearbeiten/Löschen/Ablehnen-Tests aus `practice-page.test.ts` nach `log-page.test.ts`.

**Interfaces:**
- Produces:
  - `generalHead(active: "zeit" | "log" | "gitarre" | "daten"): string`: „← Start“ (`#/`), `<h1>` „Allgemein“ / „General“, Reiter `#/zeit`, `#/log`, `#/gitarre`, `#/daten`, aktiver mit `aria-current="page"`.
  - `logPage: ShellPage`: Verhalten der heutigen Liste.

- [ ] **Step 1: Failing tests:**
  - **router:** `#/log` und `#/gitarre` sind Shell-Routen; in der Einzelversion ebenfalls erreichbar.
  - **general:** Alle vier Seiten zeigen dieselben vier Reiter, genau einer `aria-current`.
  - **tabs follow the language:** Nach `setLocale("en", …)` lauten die Reiter „Practice time · Log · Guitar · Data“.
  - **zeit:**
    - Kennzahlen gleich `periodTotals`;
    - keine Eintragsliste mehr;
    - „Nach Werkzeug“-Balken in `toolColor`;
    - Link zum Log.
  - **log:** die umgezogenen Tests (löschen nach Bestätigung, bearbeiten, Ende vor Beginn abgelehnt) gegen `logPage`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat(shell): Allgemein with practice time, log and data`

---

### Task 5: Gitarre im Rahmen

**Files:**
- Move: `tools/notes/ui/guitar-test.ts` → `src/shell/guitar-page.ts`, `guitar-test.test.ts` → `src/shell/guitar-page.test.ts` (`git mv`)
- Modify:
  - `src/shell/i18n.ts`: Block `guitar` aus Notes' Texten (de + en) und `input: { gateLabel, levelLabel, gate(db) }`.
  - `src/tools/notes/ui/i18n.ts`: diese Schlüssel entfernen.
  - `src/tools/notes/ui/guitar-input.ts`, `session.ts`, `drill.ts`: Gate-Texte aus Shell-`t().input`.
  - `src/tools/notes/tool.ts`: Route `fortschritt/gitarre` entfällt.
  - `src/shell/boot.ts`: `gitarre: guitarPage`.

**Interfaces:**
- Produces: `createGuitarPage(deps?: Partial<GuitarDeps>): ShellPage`, `guitarPage = createGuitarPage()`. `GuitarDeps` unverändert (`openInput`, `listInputs`, `raf`, `caf`). Die Seite liest und schreibt `ctx.whole.shared.settings.input`, ruft `ctx.save()`, Instrument fest `GUITAR_6_STD`, Kopf `generalHead("gitarre")`.

- [ ] **Step 1: Failing tests:**
  - alle umgezogenen Tests der Gitarren-Seite gegen `createGuitarPage` und `shellCtx()` (Gerät, Kanal, Gate in `shared.settings.input`, Stimmgerät, „German naming shows H“ über `setNaming("de")`);
  - Kopf hat den aktiven Reiter „Gitarre“;
  - `notesTool.routes` hat kein `fortschritt/gitarre` mehr;
  - Notes' Karten mit Gitarre lesen das Gate aus `shared` (bestehenden Test in `guitar-session.test.ts` auf `app.shared.settings.input` umstellen).
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün; `boundary.test.ts` grün.
- [ ] **Step 5: Commit** `feat(shell): the guitar page belongs to the frame`

---

### Task 6: Startseite

**Files:**
- Modify: `src/shell/home.ts`, `src/shell/home.test.ts`, `src/shell/i18n.ts`, `src/shared/styles.css`

**Interfaces:**
- Consumes: Task 3 (`periodTotals`, `streak`, `yearCells`, `weekByTool`, `toolColor`).
- Produces: unveränderte Signatur `homePage: ShellPage`.

Inhalt (Spezifikation „Startseite“):
- **Kachel „Allgemein“:** als letzte, Tastenkürzel n+1, drei Zeilen mit Links:
  - Übungszeit & Log → `#/zeit` mit Wochensumme;
  - Gitarre → `#/gitarre` mit „Gerät · Kanal n“ oder „nicht eingerichtet“ / „not set up“;
  - Daten → `#/daten` mit „Backup vor n Tagen“ / „noch kein Backup“.
- **Kennzahlen:** Heute, 7 Tage, 30 Tage, Serie („n Tage“ / „n days“).
- **Darunter nebeneinander:**
  - „Diese Woche“: 7 gestapelte Balken nach Werkzeug, Legende mit Summen.
  - „Dein Jahr“: Raster, Monatsnamen, Kopfzeile „n Tage geübt · längste Serie m“, Skala weniger/mehr, Tooltip pro Zelle (Datum, Dauer), `aria-label` mit der Zusammenfassung; auf schmalen Bildschirmen untereinander, das Jahr scrollt waagerecht und startet rechts.
- Die alte Zeile „Diese Woche … · Übungszeit → · Daten →“ entfällt.

- [ ] **Step 1: Failing tests:**
  - **fresh start page:** 0 min überall, Serie 0, alle Jahreszellen Stufe 0, keine Legenden-Einträge.
  - **Allgemein-Kachel:**
    - Gitarren-Zeile ohne Gerät „nicht eingerichtet“, mit Gerät „Helix LT · Kanal 1“;
    - Backup-Zeile;
    - Taste `2` (ein Werkzeug registriert) öffnet `#/zeit`.
  - **gleiche Zahlen:** „7 Tage“ auf der Startseite = „7 Tage“ auf `#/zeit` für dasselbe Log.
  - **Woche:** 7 Balken; Segmentfarbe `var(--tool-1)` für das Test-Tool; „Sonstiges“ nur bei `shell`-Zeit.
  - **Jahr:** 371 Zellen, Kopfzeile, `aria-label`.
  - Die bestehenden Startseiten-Tests (Name, Claim, Kacheln, Einstellungen, Backup-Hinweis, Speicherwarnung, ein Tastatur-Listener) bleiben grün; der Test der alten Wochenzeile wird auf die Kennzahl umgestellt.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat(shell): start page with practice overview, week and year`

---

### Task 7: Notes-Fortschritt nur mit Notes-Inhalten

**Files:**
- Modify:
  - `src/shell/types.ts` (`ToolCtx.practiceView`),
  - `src/shell/boot.ts` (liefert `practiceView` pro Werkzeug),
  - `src/shell/practice-page.ts` (Baustein für ein Werkzeug exportieren),
  - `src/tools/notes/app.ts`, `src/tools/notes/ui/progress.ts` (Reiter Noten · Übungszeit, neue Seite), `src/tools/notes/tool.ts` (Route `fortschritt/zeit`), `src/tools/notes/ui/home.ts` (Überschrift „Übungszeit“ verlinkt `#/notes/fortschritt/zeit`), `src/tools/notes/ui/i18n.ts`
- Test: `src/tools/notes/ui/progress.test.ts`, `src/shell/practice-page.test.ts`

**Interfaces:**
- Produces:
  - `ToolCtx.practiceView(el: HTMLElement): void`: rendert für das Werkzeug des Kontexts:
    - Kennzahlen Heute / 7 Tage / 30 Tage / Gesamt (nur `<id>.*`),
    - letzte 30 Tage nach Bereich in den Bereichsfarben (`--tool-<area>`),
    - Aufteilung nach Bereich,
    - Link „Log bearbeiten →“ auf `#/log`.
  - Notes' `App.practiceView?` (optional wie die anderen Kontext-Teile).
  - Shell-Baustein: `renderToolPractice(el: HTMLElement, whole: Whole, tools: Tool[], toolId: string): void` in `practice-page.ts`.

- [ ] **Step 1: Failing tests:**
  - Notes-Fortschritt hat genau die Reiter `#/notes/fortschritt` und `#/notes/fortschritt/zeit` (der Test aus Phase 1 wird angepasst);
  - die Notes-Übungszeit zeigt `notes.karten` und `notes.drill`, aber keine `shell`- oder `test.*`-Zeit;
  - sie enthält einen Link auf `#/log` und keine Bearbeiten-Knöpfe;
  - `notesTool.area("fortschritt/zeit")` ist `"other"`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün; `boundary.test.ts` grün.
- [ ] **Step 5: Commit** `feat(notes): progress shows notes and Notes practice time only`

---

### Task 8: Doku und Abnahme

**Files:** `AGENTS.md` (Layout: `src/shared/audio`, „Allgemein“-Seiten, `practiceView`, `liftShared`), `README.md` (Startseite, „Allgemein“)

- [ ] **Step 1:** Doku nachziehen.
- [ ] **Step 2:** `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` grün.
- [ ] **Step 3: Browser-Abnahme** per Screenshot-Skript, beide Themes:
  - Startseite mit und ohne Übungszeit;
  - „Allgemein“ mit allen vier Reitern;
  - Notes-Fortschritt mit beiden Reitern;
  - `notes.html`: `#/` zeigt „Allgemein“-Kachel, „← Start“ führt dorthin.
- [ ] **Step 4:** Gitarren-Seite mit Fake-Mikrofon (Chromium-Flags aus `AGENTS.md`, WAV mit gezupftem Ton aus `src/shared/audio/test-signals.ts`): Gerät öffnet, Pegel und Stimmgerät reagieren.
- [ ] **Step 5: Commit** `docs: Allgemein, shared audio and the practice overview`
