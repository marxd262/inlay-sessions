# Phase 3: Vibrato Coach, Bend Coach, gemeinsame Eingabe – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine gemeinsame Geräteöffnung versorgt alle Werkzeuge. Vibratos Messtechnik wird gemeinsame Schicht, die Kalibrierung gehört dem Rahmen, und Inlay Vibrato Coach und Inlay Bend Coach ziehen als Werkzeuge ein.

**Architecture:** `src/shared/audio/` öffnet das Gerät einmal (Analyser für Notes wie heute, lückenlose Aufnahme bei Bedarf) und teilt es über Anmelden/Abmelden mit kurzer Nachfrist. `src/shared/measure/` enthält Vibratos DSP und einen `engine`-Adapter mit Vibratos bisheriger Schnittstelle, sodass Vibratos Seiten kaum geändert werden. Kalibrierung liegt in `shared.settings.calibration` und auf `#/gitarre`.

**Tech Stack:** TypeScript strict, Vite 8, Vitest 5 + happy-dom + fake-indexeddb; neue Abhängigkeit `pitchy` 4.1.0 (MIT).

**Spec:** `docs/superpowers/specs/2026-12-02-phase-3-vibrato-bends-design.md`. Quelle: `C:/dev/git/vibrato-bend-trainer` @ `5c953e8`.

## Global Constraints

- Alles per `file://`, kein Framework; einzige neue Abhängigkeit `pitchy@^4.1.0`. Ihr Lizenzhinweis (und der von `fft.js`) steht als HTML-Kommentar in jeder gebauten Datei mit Messschicht (Text aus Vibratos `index.html`).
- Grenzen:
  - Shell und `src/shared/` importieren nichts aus `src/tools/`.
  - Kein Werkzeug importiert ein anderes (`src/tools/<a>` ↛ `src/tools/<b>`).
- **Notes' Erkennung bleibt inhaltlich unverändert**:
  - keine Änderung an `pitch.ts`, `note-tracker.ts`, `guitar-answers.ts`, Gate- und Antwortfenster-Konstanten;
  - Notes-Tests werden nicht inhaltlich geändert.
- Kanal-Nummern:
  - `shared.settings.input.channel` ist **1-basiert** (wie Notes);
  - Vibratos Engine-Schnittstelle bleibt **0-basiert**;
  - umgerechnet wird nur im Adapter.
- Bend-Ziele: ½ / 1 / 1½ / 2 Töne = **100 / 200 / 300 / 400 Cent**, Standard **200**. Ausgangston aus den ersten **100 ms**.
- Nachfrist beim Abmelden der Eingabe: **1500 ms** (Seitenwechsel öffnen das Gerät nicht neu).
- Texte de + en, Tokens, Datenformat `Whole` Version 1, Normalisierung Feld für Feld.
- Arbeit auf Zweig `phase-3`.
- Vitest aus `C:/dev/git/inlay-sessions`.
- Fertig heißt: `npm test`, `npx tsc --noEmit -p .`, `npm run build` grün. Die Befehlskette bricht bei rotem Test ab; nach dem Testlauf wird der Exit-Code geprüft, keine Textzeile.

## Review Focus

1. **Werkzeugwechsel während einer Messung** (Vibrato frei → Notes Karten): Das Gerät bleibt offen, es gibt kein zweites `getUserMedia`, Karten antworten. → Task 1 Test „acquire within the grace period reuses the open device“.
2. **Gerät wird abgezogen**, während zwei Seiten nacheinander es nutzten: Jede angemeldete Seite erfährt `onEnded`. → Task 1 Test „ended reaches every holder“.
3. **Kalibrierung noch nicht gemacht**: Vibrato- und Bend-Seiten führen per Link auf `#/gitarre`, statt still nichts zu messen. → Task 4 und Task 5 Tests „not calibrated links to #/gitarre“.
4. **Bend erreicht das Ziel nicht oder es ist gar kein Bend** (gerader Ton): Die Zeile zeigt „nicht erreicht“ mit dem höchsten Punkt; kein Absturz, keine leere Zeile. → Task 5 Test „straight note and short bend“.
5. **Kanal 2 an einem Mehrkanal-Interface** (Helix): Vibrato und Bends messen denselben Kanal, den Notes nutzt; 1-basiert in den Einstellungen, 0-basiert in der Engine. → Task 2 Test „shared channel 2 captures index 1“.

---

### Task 1: Gemeinsame Eingabe

**Files:**
- Create: `src/shared/audio/capture.ts` (Worklet aus Blob-URL + ScriptProcessor-Rückfall, aus Vibratos `engine.ts`), `src/shared/audio/hub.ts`, Tests `capture.test.ts`, `hub.test.ts`
- Modify: `src/shared/audio/input.ts` (`AudioInput` + `ctx`, `onChunk`, `setChannel`); Default-`openInput` in `src/tools/notes/ui/{guitar-input,session,drill}.ts` und `src/shell/guitar-page.ts` → `openShared`

**Interfaces:**
- Produces:
  - `AudioInput` zusätzlich:
    - `ctx: AudioContext`;
    - `onChunk(l: (c: { samples: Float32Array; frame: number; peaks: Float32Array }) => void): () => void` — legt den Aufnahme-Knoten beim ersten Abonnenten an;
    - `setChannel(channel0: number): void` — welcher Kanal aufgenommen wird, 0-basiert.
  - `openShared(o: { deviceId: string | null }): Promise<AudioInput>`:
    - Ist schon ein Gerät mit derselben `deviceId` offen (oder `null` und irgendeins offen), liefert es dasselbe Gerät mit Zähler +1.
    - `close()` dieses Handles meldet ab. Bei Zähler 0 wird nach `RELEASE_GRACE_MS = 1500` geschlossen, außer jemand meldet sich vorher an.
    - Eine andere `deviceId` schließt das alte Gerät sofort und öffnet das neue.
  - `onEnded`-Rückrufe aller Halter werden aufgerufen, wenn die Spur endet.

- [ ] **Step 1:** Zweig `phase-3` anlegen.
- [ ] **Step 2: Failing tests** `hub.test.ts`:
  - **acquire within the grace period reuses the open device:** Zwei `openShared` hintereinander ergeben eine Öffnung. `close()` des ersten, dann innerhalb von 1500 ms `openShared` → kein zweites Öffnen. Nach 1500 ms ohne Anmeldung → geschlossen.
  - **ended reaches every holder.**
  - **another device id reopens.**
  - Die Fake-Fabrik zählt die Öffnungen; Zeit über `vi.useFakeTimers()`.
- [ ] **Step 3: Failing tests** `capture.test.ts`:
  - ohne `onChunk` kein Knoten;
  - mit `onChunk` Blöcke des gewählten Kanals;
  - `setChannel` wechselt;
  - ohne `AudioWorklet` der ScriptProcessor-Rückfall.
  - Mit einem Fake-`AudioContext` im Stil der vorhandenen Notes-Tests.
- [ ] **Step 4:** FAIL.
- [ ] **Step 5:** Implementieren und Notes' Default-Deps auf `openShared` umstellen.
- [ ] **Step 6:** Volle Suite grün (Notes-Tests unverändert).
- [ ] **Step 7: Commit** `feat(shared): one shared guitar input for all tools`

---

### Task 2: Messschicht

**Files:**
- Create: `src/shared/measure/`:
  - aus Vibrato `src/dsp/*` (mit Tests), `src/audio/clicks.ts`;
  - `engine.ts` (Adapter);
  - `ui/live.ts` und `ui/input-ui.ts` (aus Vibratos `ui/`, App-Zugriffe auf die Parameter unten umgestellt).
- Modify: `package.json` (`pitchy`, Skript `"sweep": "vitest run src/shared/measure/choose-params.test.ts --silent=false"`).

**Interfaces:**
- Consumes: Task 1 `openShared`, `AudioInput.onChunk/setChannel/ctx`.
- Produces:
  - `engine` mit Vibratos Schnittstelle: `state`, `now`, `ctx`, `open(deviceId, channel0)`, `resume()`, `close()`, `onChunk(l)`, `setChannel(channel0)`, `onChange(l)`, `static listInputs`. `state` wie Vibratos `EngineState` (Peaks und `silentFor` aus den Blöcken).
  - `inputRow(el, ctx: MeasureCtx, onReady)`, `isSetUp(ctx)`, `threshold(ctx)` mit `MeasureCtx = { shared: Shared; save(): boolean; ping?(): void }`.
  - Gerät und Kanal kommen aus `shared.settings.input` (Kanal − 1 für die Engine), Kalibrierwerte aus `shared.settings.calibration` (Task 3).
  - „Nicht eingerichtet“ verlinkt `#/gitarre`.

- [ ] **Step 1:** Dateien kopieren (`git` hat sie nicht: Kopie mit Hinweis auf den Quell-Commit im Commit-Text), Importe anpassen, `pitchy` installieren.
- [ ] **Step 2: Failing tests:**
  - umgezogene DSP-Tests (sie laufen sofort, wenn die Importe stimmen);
  - neu `engine.test.ts`: **shared channel 2 captures index 1**;
  - `open` meldet bei `openShared` an, `close` meldet ab;
  - `state.peaks`/`silentFor` aus Blöcken.
- [ ] **Step 3:** FAIL (Adapter fehlt).
- [ ] **Step 4:** Implementieren.
- [ ] **Step 5:** Suite, tsc, build grün; Grenz-Test grün.
- [ ] **Step 6: Commit** `feat(shared): the measuring layer for vibrato and bends`

---

### Task 3: Kalibrierung im Rahmen

**Files:**
- Modify:
  - `src/shell/types.ts` (`SharedSettings.calibration`),
  - `src/shell/whole.ts` (Default + Normalisierung),
  - `src/shell/guitar-page.ts` (Abschnitt),
  - `src/shell/i18n.ts` (Kalibrierungstexte aus Vibratos `i18n.ts`, de + en).
- Create: `src/shell/calibration.ts` (Abschnitt „Kalibrierung“ aus Vibratos `guitarPage`: Anschluss, Rauschboden, Latenz 8 Klicks, Übersprechen nur bei Mikrofon, A4)
- Test: `src/shell/whole.test.ts`, `src/shell/calibration.test.ts`

**Interfaces:**
- Produces: `SharedSettings.calibration: { inputType: "di" | "mic"; floorRms: number | null; latencySec: number | null; bleed: { startSec: number; endSec: number } | null; bleedMeasured: boolean; a4: number }`.
  - Standard: `{ inputType: "di", floorRms: null, latencySec: null, bleed: null, bleedMeasured: false, a4: 440 }`.
  - Normalisierung wie Vibratos `normalize`: `floorRms` 0–1, `latencySec` −1…1, `a4` 430–450.
- `renderCalibration(el: HTMLElement, ctx: ShellCtx): () => void`.

- [ ] **Step 1: Failing tests:**
  - Normalisierung inkl. Grenzwerte und kaputter `bleed`;
  - `#/gitarre` zeigt den Abschnitt;
  - Rauschboden messen mit einem Fake-`engine` speichert `floorRms` und ruft `save`;
  - A4 = 442 wird gespeichert;
  - Übersprechen nur bei `mic` sichtbar.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün.
- [ ] **Step 5: Commit** `feat(shell): guitar calibration belongs to the frame`

---

### Task 4: Inlay Vibrato Coach

**Files:**
- Create: `src/tools/vibrato/`:
  - `tool.ts`, `data.ts`, `app.ts`;
  - `exercises/` (`config.ts`, `grade.ts`, `trend.ts` + Tests);
  - `ui/` (`home.ts`, `exercises.ts`, `free.ts`, `result.ts`, `explain.ts`, `fmt.ts`, `practice-view.ts`, `progress.ts` nur Übungen, `i18n.ts`);
  - `vibrato.html`, `src/entries/vibrato.ts`.
- Modify:
  - `src/entries/toolkit.ts` (`[notesTool, vibratoTool]`),
  - `src/shell/db.ts` (`DB_VERSION = 2`),
  - `scripts/build.mjs`, `vite.config.ts` (Ziel `vibrato`),
  - `src/shell/boundary.test.ts` (Werkzeug ↛ Werkzeug).

**Interfaces:**
- Consumes: Task 2 (`engine`, `inputRow`, DSP), Task 3 (`calibration`).
- Produces:
  - `vibratoTool: Tool<VibratoState>`, id `vibrato`, Name „Inlay Vibrato Coach“.
  - Routen `""`, `uebungen`, `uebung` (Arg = Übungs-id), `frei`, `fortschritt`, `fortschritt/zeit`.
  - `area`: `uebungen`/`uebung` → `uebungen`, `frei` → `frei`, sonst `other`.
  - `text().areas = { uebungen: "Übungen", frei: "Frei spielen" }` (en „Exercises“, „Free play“).
  - `VibratoState = { settings: { inARow: Record<string, boolean>; nearMissMargin: number; tuningTolCents: number }; attempts: StoredAttempt[] }`.
  - IndexedDB:
    - kv `settings`;
    - Zeilen-Speicher `attempts` (Index `ts`), angefügt, nie umgeschrieben.
  - `summary`: „Weiter: <Schritt> <Titel>“ der nächsten nicht bestandenen Übung, sonst „Alle Übungen bestanden“.
  - Vibratos Seiten bekommen `App = { state, shared, save, ping?, pauseTracking?, onLocale?, practiceView? }`.
  - Zugriffe werden umgestellt:
    - `app.store.state.settings.{inARow,nearMissMargin,tuningTolCents}` → `app.state.settings.…`;
    - `…{floorRms,latencySec,bleed,bleedMeasured,a4,inputType}` → `app.shared.settings.calibration.…`;
    - `…{deviceId,deviceLabel,channel}` → `app.shared.settings.input` (Kanal 1-basiert);
    - `…{lang,theme,tracker}` und `practice` → `app.shared`;
    - `attempts` → `app.state.attempts`.
  - Vibratos Seiten für Übungszeit, Daten und Gitarre und die Sprach-/Design-Wahl auf seiner Startseite entfallen.
  - Startseite mit „← Inlay Sessions“.
  - Fortschritt-Reiter `#/vibrato/fortschritt`, `#/vibrato/fortschritt/zeit`.

- [ ] **Step 1: Failing tests:**
  - umgezogene Vibrato-Tests (Bewertung, Trend, Erklärtexte, Übungszeit) gegen die neuen Pfade;
  - neu `tool.test.ts`: Routen, Bereiche, Kachel-Zusammenfassung mit und ohne Läufe;
  - `data.test.ts`: Läufe über `ShellDb` round-trip, zweites Speichern schreibt nichts;
  - `ui`: **not calibrated links to #/gitarre** (Übungsseite und Frei spielen ohne `floorRms`);
  - `boundary.test.ts`: kein `src/tools/<a>` importiert `src/tools/<b>`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün; `notes.html`, `index.html`, `vibrato.html` per `check:file`.
- [ ] **Step 5: Commit** `feat(vibrato): Inlay Vibrato Coach as a tool`

---

### Task 5: Inlay Bend Coach

**Files:**
- Create: `src/tools/bends/` (`tool.ts`, `data.ts`, `ui/measure.ts`, `ui/i18n.ts` + Tests), `bends.html`, `src/entries/bends.ts`
- Modify: `src/entries/toolkit.ts` (`[notesTool, vibratoTool, bendsTool]`), `scripts/build.mjs`, `vite.config.ts`

**Interfaces:**
- Consumes: Task 2 (`engine`, `inputRow`, `contour`, `freeReference`, `bend`, Held-Note-Erkennung wie in Vibratos `free.ts`), Task 3.
- Produces:
  - `bendsTool: Tool<{ targetCents: 100 | 200 | 300 | 400 }>`, id `bends`, Name „Inlay Bend Coach“.
  - Route `""` (Messseite), `area` → `messen`, `areas = { messen: "Messen" }` (en „Measure“).
  - Datenteil nur kv `targetCents`, Standard 200, ohne Zeilen-Speicher.
  - `measureBend(note, a4: number, targetCents: number): BendRow`:
    - `BendRow = { startNote: string; targetCents: number; reached: boolean; peakCents: number; reachMs: number | null; overshootCents: number | null; holdStdCents: number | null; holdVibrato: boolean; released: boolean; landingCents: number | null; step: { semitones: number; offsetCents: number } }`.
    - `step` = nächster halber Ton zur Median-Höhe im Halten (oder zum höchsten Punkt, wenn nicht erreicht).

- [ ] **Step 1: Failing tests** `measure.test.ts`, mit synthetischen Kurven aus `src/shared/measure/test-signals.ts`:
  - Bend auf 200 c erreicht in 150 ms → `reached`, `reachMs ≈ 150`;
  - 20 c Überschießen;
  - Halten ruhig;
  - Landung ±5 c;
  - **Ziel 200, gehalten bei 165 c** → `step = { semitones: 2, offsetCents: -35 }` und Anzeige „1 Ton, −35 c“;
  - **straight note and short bend**: gerader Ton → `reached: false`, `peakCents ≈ 0`, Zeile „nicht erreicht · höchster Punkt 0 c“; Bend auf 120 c bei Ziel 300 → nicht erreicht, `step` 1 Ton −80 c;
  - Ziel-Wahl speichert `targetCents` und ruft `save`;
  - **not calibrated links to #/gitarre**;
  - Tabelle neuester Eintrag oben, beim Verlassen leer.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Suite, tsc, build grün; `check:file` mit vier Dateien.
- [ ] **Step 5: Commit** `feat(bends): Inlay Bend Coach, a bend measuring tool`

---

### Task 6: Lizenz, Doku, Abnahme

**Files:** `index.html`, `notes.html`, `vibrato.html`, `bends.html` (Lizenzkommentar), `scripts/file-check.mjs` (vier Dateien), `README.md`, `AGENTS.md`

- [ ] **Step 1: Failing test** `src/shell/license.test.ts`: Jede HTML-Datei, die die Messschicht einbindet (`index.html`, `vibrato.html`, `bends.html`), enthält „pitchy“ und „fft.js“ samt MIT-Text.
- [ ] **Step 2:** Lizenzkommentar ergänzen, Doku:
  - Layout (`shared/audio`, `shared/measure`, Werkzeuge `vibrato`, `bends`),
  - gemeinsame Eingabe mit Anmelden/Abmelden,
  - Kalibrierung,
  - Grenze Werkzeug ↛ Werkzeug.
- [ ] **Step 3:** `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` grün.
- [ ] **Step 4: Browser-Abnahme** per Skript (Edge, `file://`, simuliertes Mikrofon mit gezupftem A2 und einem synthetischen Bend-WAV):
  - Karten antworten über die gemeinsame Eingabe;
  - Vibrato „Frei spielen“ zeigt eine Zeile;
  - Bend Coach misst den Bend;
  - Wechsel Notes → Vibrato öffnet das Gerät nicht neu (Zähler im Skript über `getUserMedia`-Wrapper);
  - Screenshots beider Themes.
- [ ] **Step 5: Commit** `docs: phase 3 layers, license notes and acceptance`
