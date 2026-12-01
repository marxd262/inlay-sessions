# Phase 1: Shell und Inlay Notes – Design

Stand: 2026-12-01. Grundlage: [Entscheidungen und Plan](../../design/2026-12-01-inlay-sessions-entscheidungen.md).

## Absicht

Inlay Sessions bekommt sein Fundament: eine eigenständige, getestete **Shell** (Start, Routing, Speichern, Sprache, Theme, Übungszeit, Backup), in die Tools sich einhängen. Das erste Tool ist **Inlay Notes**, das heutige NoteLearner.

Ziel: Nach Phase 1 übt der Nutzer im Alltag im Toolkit statt im alten NoteLearner. Der bisherige Fortschritt kommt beim ersten Start mit.

Warum die volle Shell schon jetzt (statt NoteLearners Start nur umzuziehen): Die Shell soll für sich testbar sein, damit sich zeigt, dass das Modell trägt, bevor das zweite Tool kommt. Ihre Schnittstellen werden nach **beiden** bekannten Verbrauchern geschnitten: NoteLearner (`src/main.ts`) und Vibrato Coach (`vibrato-bend-trainer/src/main.ts`, `core/store.ts`). Beide haben fast denselben App-Vertrag und speichern dieselben gemeinsamen Dinge.

## Ziele

1. Repo `C:\dev\git\inlay-sessions` mit der vollständigen Git-History von NoteLearner.
2. Shell in `src/shell/` mit eigenen Tests, die ohne Notes-Code laufen (Test-Tool).
3. Inlay Notes in `src/tools/notes/`: Funktion und Verhalten wie NoteLearner heute.
4. Ein gemeinsamer, versionierter Datensatz: gemeinsamer Teil + ein Bereich pro Tool.
5. Einmalige Übernahme der alten NoteLearner-Daten beim ersten Start.
6. Build: `dist/index.html` (Toolkit) und `dist/notes.html` (Einzelversion), beide per `file://` lauffähig.
7. CI: Typprüfung, Tests, Build, Deploy nach `marxd262.github.io/inlay-sessions`.

## Nicht-Ziele

- Kein Vibrato Coach, Bend Coach oder Metronom (Phase 3 und 5).
- Keine Vereinheitlichung von Audio, Tuner oder Gitarren-Einstellungen (Phase 4). Die Gitarren-Seite bleibt vorerst bei Notes.
- Kein Redesign: Notes sieht aus und verhält sich wie NoteLearner. Neu sind nur Shell-Startseite, Namen und Navigation.
- Das alte NoteLearner-Repo und seine URL bleiben unangetastet.
- Keine PWA für die Einzelversion `notes.html` (erst wenn die alte URL umgestellt wird).

## Anti-Ziele (wäre ein Fehlschlag, auch wenn es läuft)

- Fortschritt geht verloren oder wird stillschweigend verworfen.
- Das Toolkit schreibt in die Speicher der alten App (IndexedDB `notelearner`, localStorage `notelearner.v1`, Kanal `notelearner`, Caches `notelearner-*`). Beide liegen auf demselben Origin `marxd262.github.io`.
- Tests werden gelöscht oder abgeschwächt, damit es grün wird.
- `file://` funktioniert nicht mehr.
- Die Shell kennt Notes-Begriffe (Karten, Drill, Griffbrett-Stand). Dann taugt sie nicht für das nächste Tool.

## Randbedingungen

- Stack wie gehabt: TypeScript strict, Vite, Vitest + happy-dom, `vite-plugin-singlefile`, kein Framework, keine neuen Abhängigkeiten ohne Not.
- Alles muss von `file://` laufen: keine ES-Module-Worker, kein `fetch` lokaler Dateien.
- NoteLearners Konventionen gelten weiter (`AGENTS.md`): Tests zuerst, alle Texte de + en über i18n, Design-Tokens, keine Gradients, Glows, Emoji oder Großbuchstaben-Labels.
- Windows: Vitest aus einem Pfad mit großem Laufwerksbuchstaben starten (`C:/dev/...`).

## Ansätze

| | Inhalt | Abwägung |
|---|---|---|
| A: Umziehen statt umbauen | `main.ts` wird unverändert zur Shell, Datensatz bleibt NoteLearners `AppState`, Aufteilung in Phase 2 | Klein (2–3 Tage), wenig Risiko; aber Shell bleibt bis Phase 2 „NoteLearner-förmig“ und nicht für sich testbar |
| **B: Volle Shell sofort** (gewählt) | Shell als tool-unabhängige Schicht mit eigenem Speicher-Modell, Notes wird reines Tool | Größer (ca. 4–5 Tage), mehr Umbau an getestetem Code; dafür Shell für sich testbar, Phase 2 schrumpft |
| C: Iframes unter einer Startseite | Tools bleiben eigene Apps | Verworfen: widerspricht gemeinsamem Datensatz und einheitlichem Gefühl |

Der Nutzer hat B gewählt, damit die Shell für sich getestet werden kann. Das Risiko von B (Schnittstellen nur nach einem Vorbild) ist gemindert, weil Vibratos Bedürfnisse bekannt sind und in den Schnitt einfließen.

## Design

### Struktur

```
src/shell/          Boot, Router, Registry, Persistenz, Migration, Startseite,
                    Übungszeit (Leiste + Seite), Daten-Seite, Theme, Shell-Texte, Styles
src/shared/         vorerst nur, was Shell und Notes beide brauchen (Icons, fmt, Notennamen …)
src/tools/notes/    alles NoteLearner-Spezifische (core/, drill/, audio/, ui/)
src/entries/        toolkit.ts (alle Tools), notes.ts (nur Notes)
```

### Tool-Vertrag

Ein Tool ist ein Objekt, das die Shell registriert. Genaue Typen legt der Umsetzer fest; inhaltlich:

- `id` (z. B. `"notes"`), Name je Sprache (`Inlay Notes`), Icon, kurze Beschreibung für die Kachel
- `routes`: Unterseiten relativ zum Tool (`""` = Tool-Start, `"drill"`, `"karten"` …), jede eine `Page`
- `areas`: die Bereiche für die Übungszeit (Notes: `karten`, `drill`, `weak`) und welche Route zu welchem Bereich gehört
- Datenbereich: Default, `normalize(raw)` für unvertrauenswürdige Eingaben (gespeichert, Import), Version
- optional: eine kleine Zusammenfassung für die Startseiten-Kachel (z. B. „42 / 132 frei“)
- optional: Zeilen-Speicher (siehe Persistenz), z. B. Notes' `attempts`
- optional: Migrationen von Alt-Daten (Notes: aus NoteLearner)

Die Shell gibt jeder Seite einen App-Kontext. Er ist aus den beiden heutigen `App`-Typen vereinigt:
- `shared` (gemeinsame Einstellungen),
- der eigene Datenbereich des Tools,
- `save()`,
- `notice(msg)`,
- `ping()` (Aktivität für die Übungszeit),
- `pauseTracking()`,
- `onLocale()`,
- Infos zum Speicher (IndexedDB oder localStorage).

`Page = (root, app, arg?) => cleanup`, wie heute in beiden Apps.

### Routing

- `#/` – Shell-Startseite mit allen Tools.
- `#/<tool>/<route>` – Seiten der Tools, z. B. `#/notes`, `#/notes/drill`, `#/notes/fortschritt/gitarre`.
- `#/zeit` und `#/daten` – Shell-Seiten: Übungszeit über alle Tools, Backup/Import/Speicher.
- Unbekannte Route → `#/`.
- Einzelversion: `#/` leitet auf den Start des einzigen Tools um, keine Kachel-Seite.

Die Unterrouten von Notes behalten ihre heutigen Namen. Das ist bewusst so, um wenig zu ändern und alte Tests weiter zu nutzen.

### Datensatz

**Gemeinsam (Shell):**
- `lang`, `theme`,
- `naming` (Notennamen-Schreibweise; betrifft jedes Tool, das Noten zeigt),
- Tracker-Einstellungen (`auto`, `collapsed`),
- `persistAsked`, `lastExport`,
- Übungszeit (`practice`: Log, Stoppuhr, Timer).

**Pro Tool:** alles Übrige. Bei Notes: `targetMs`, `cardTypes`, `weakN`, `instrumentId`, `answerInput`, `autoNextBy`, `sound`, `drill`, `input`, `unlocked`, `cards`.

Das `input` (Audiogerät) bleibt bis Phase 4 bei Notes, auch wenn es später gemeinsam wird.

**Übungszeit-Log:** Jeder Eintrag nennt Tool und Bereich (z. B. `notes.drill`). Alte Einträge `karten`/`drill`/`weak`/`other` werden zu `notes.karten` usw.

Für Zeit außerhalb eines Tools (Startseite, Shell-Seiten) entscheidet der Umsetzer zwischen einem Eintrag `shell` und der heutigen Logik, `other` dem zuletzt genutzten Tool zuzuordnen. Ziel: Die Gesamtzeit stimmt mit der heutigen überein.

**Version:** Der Gesamtstand ist versioniert. Shell und Tools normalisieren ihre Teile Feld für Feld (wie `loadState`/`normalize` heute). Korrupte Daten werden gesichert, nie verworfen (heute `notelearner.v1.corrupt-<ts>`, künftig unter neuem Präfix).

### Persistenz

- IndexedDB-Datenbank **`inlay-sessions`**, Fallback localStorage **`inlay-sessions.v1`** (wie heute: wenn der Browser IndexedDB verweigert).
- Stores:
  - `state` (Schlüssel/Wert, Schlüssel mit Präfix: `shell.settings`, `notes.settings`, `notes.unlocked` …),
  - `practice` (Übungszeit-Zeilen, gemeinsam),
  - Zeilen-Stores der Tools mit Präfix (`notes.attempts`).
- Ein neues Tool mit Zeilen-Store erhöht die DB-Version; das Upgrade legt fehlende Stores an.
- Verhalten wie heute:
  - nur Änderungen schreiben,
  - schnelle Folgeänderungen bündeln (250 ms),
  - beim Verlassen oder Verstecken der Seite sofort schreiben,
  - Banner bei Speicherfehler,
  - einmal um dauerhaften Speicher bitten.
- Tab-Sync über `BroadcastChannel("inlay-sessions")` bzw. `storage`-Event, mit „Stand aus anderem Tab übernommen“.
- Toolkit und Einzelversion nutzen **dieselben** Namen: liegen sie nebeneinander (gleicher Origin), teilen sie die Daten.
- Alle Namen der alten App (`notelearner`, `notelearner.v1`, `notelearner.probe`, `notelearner-*`) werden nur gelesen, nie geschrieben.

### Übernahme der NoteLearner-Daten

Beim Start, bevor die erste Seite rendert:
1. Gibt es im neuen Speicher eine Marke `shell.migrated.notelearner`, passiert nichts.
2. Sonst wird die alte IndexedDB `notelearner` gelesen. Fehlt sie, wird das localStorage `notelearner.v1` gelesen.
   - Gelesen wird mit dem vorhandenen NoteLearner-Code (`IdbStore.open(factory, "notelearner")` → `load()`, bzw. `loadState`).
   - **Vorher wird geprüft, ob die alte Datenbank existiert** (`indexedDB.databases()`, wo verfügbar). Ein `open()` würde sie sonst leer anlegen.
3. Gefundene Daten werden in den neuen Aufbau umgeschrieben und gespeichert, dann wird die Marke gesetzt (mit Zeitpunkt).
4. Gibt es keine alten Daten, wird nur die Marke gesetzt.
5. Die Marke verhindert, dass später gelöschte Daten durch eine zweite Übernahme zurückkommen.
6. Hinweis an den Nutzer nach erfolgreicher Übernahme (einmalig, de/en).

Danach Geübtes im alten NoteLearner kommt nicht mehr mit. Das hat der Nutzer so entschieden.

### Startseite der Shell

```
Inlay Sessions                          Sprache ▾  Design ▾  Notennamen ▾
guitar practice that measures, not judges.

┌ Inlay Notes ──────────────────┐
│ Töne auf dem Griffbrett finden │
│ 42 / 132 frei              1 › │
└────────────────────────────────┘
(weitere Kacheln ab Phase 3)

Diese Woche  3 h 20 min        Übungszeit ›   Daten ›
[Backup-Hinweis, wenn fällig]
──────────── Übungszeit-Leiste (unten, wie heute) ────────────
```

- Tasten 1…n öffnen die Tools (wie die Modus-Tasten heute).
- Einstellungen für Sprache, Design und Notennamen wandern von Notes' Startseite hierher.
- Backup-Erinnerung und Speicher-Warnung zeigt die Shell, für den gesamten Datensatz.
- Notes' eigene Startseite (`#/notes`) behält Modi, Griffbrett-„Stand“ und Fortschritt und verliert nur die globalen Einstellungen. Sie bekommt einen Weg zurück zu Inlay Sessions.
- Das genaue Aussehen orientiert sich an NoteLearners Startseite und Vibratos Kachel-Startseite. Feinschliff im Browser, beide Themes prüfen.

### Seiten-Zuordnung

| Heute (NoteLearner) | Phase 1 |
|---|---|
| Start: Einstellungen, Modi, Stand | Einstellungen → Shell-Start; Modi + Stand → `#/notes` |
| Fortschritt (Übersicht) | `#/notes/fortschritt` |
| Fortschritt › Zeit | Shell `#/zeit`, mit Aufteilung nach Tool und Bereich |
| Fortschritt › Daten | Shell `#/daten`; Export/Import des **ganzen** Datensatzes |
| Fortschritt › Gitarre | `#/notes/fortschritt/gitarre` (bis Phase 4) |

Notes' Fortschritt-Tabs verlinken auf die Shell-Seiten.

**Export-Format:**
- Neues versioniertes Format für den ganzen Datensatz.
- Der Import akzeptiert zusätzlich alte NoteLearner-Exporte und leitet sie durch dieselbe Übernahme.

### Logo

- Inlay Sessions bekommt für Phase 1 ein schlichtes Platzhalter-Zeichen: ein Perlmutt-Punkt wie ein Dot-Inlay, im Akzent-Blau auf Graphit.
- Es dient als Startseiten-Zeichen, Favicon (folgt dem Theme wie heute) und PWA-Icon. Die PNGs rendert `scripts/make-icons.mjs`.
- NoteLearners Zeichen bleibt das Icon der Kachel „Inlay Notes“.
- Ein richtiges Logo wird später gesondert entworfen. (Vom Nutzer bestätigt.)

### Texte

- `shell/i18n.ts` für Shell-Texte (Start, Übungszeit, Daten, Speicherfehler, Übernahme-Hinweis).
- `tools/notes/i18n.ts` für Notes, beide de + en, jeweils `en` gegen `de` typisiert.
- `setLocale` stellt beide um.
- Texte, die heute in NoteLearners i18n liegen und zur Shell wandern, ziehen mit um.
- **Offen, später zu entscheiden:** Tool-Namen und Claim in der deutschen Oberfläche, ob englisch als Marke oder übersetzt. Für Phase 1 stehen sie in beiden Sprachen englisch („Inlay Sessions“, „guitar practice that measures, not judges.“), aber trotzdem über i18n, damit sich das später mit einer Zeile ändern lässt.

### Build

- `scripts/build.mjs` ruft Vite **einmal pro Ziel** auf: `vite-plugin-singlefile` kann nicht mehrere Einstiegspunkte in einem Lauf bündeln.
- Ziele: `index.html` (Toolkit, Einstieg `entries/toolkit.ts`) und `notes.html` (Einstieg `entries/notes.ts`). Beide landen in `dist/`.
- `public/` (Service Worker, Manifest, Icons) gehört zum Toolkit:
  - `sw.js` mit Cache-Präfix `inlay-sessions-`,
  - Manifest „Inlay Sessions“, `start_url`/`scope` `./`.
- `npm run dev` startet das Toolkit. `npm run dev:notes` startet die Einzelversion, falls ohne Aufwand möglich; sonst entfällt es.
- `npm test`, `npx tsc --noEmit -p .`, `npm run build` müssen grün sein.
- **Als Erstes einen kleinen Durchstich bauen:** zwei Einstiegspunkte, zwei Dateien, beide per `file://` geöffnet. Das ist das größte technische Risiko.

### CI

- `pages.yml` aus NoteLearner übernehmen: Typprüfung, Tests, Build, Deploy `dist/`.
- Ziel-URL `marxd262.github.io/inlay-sessions`. Das GitHub-Repo `inlay-sessions` legt der Nutzer an, oder es wird nach Rückfrage angelegt. Pages-Quelle: „GitHub Actions“.

### History

1. NoteLearner wird ins neue Repo geklont, dann alles in **einem** Commit an die neue Stelle verschoben (`git mv`), damit `git log --follow` die Geschichte jeder Datei zeigt.
2. Die schon vorhandenen Dokumente in `docs/` kommen in einem eigenen Commit dazu.
3. NoteLearners `docs/` wandert nach `docs/notes/`.
4. `origin` zeigt danach auf das neue GitHub-Repo, nicht auf NoteLearner.

### Tests und Abnahme

- **Alle heutigen NoteLearner-Tests (~460)** laufen, angepasst an neue Pfade, Routen und Namen, ohne inhaltlich abgeschwächt zu werden.
- **Shell-Tests mit einem Test-Tool** (minimales Fake-Tool, zwei Routen, kleiner Datenbereich, ein Zeilen-Store):
  - Registrierung, Routing, unbekannte Route,
  - Übungszeit pro Tool und Bereich,
  - Speichern und Laden über IndexedDB (`fake-indexeddb`) und den localStorage-Fallback,
  - Normalisierung kaputter Daten,
  - Tab-Sync,
  - Einzelversion (nur ein Tool, `#/` leitet um).
- **Übernahme-Tests:**
  - alte IndexedDB vorhanden,
  - nur altes localStorage,
  - nichts vorhanden (keine leere `notelearner`-DB angelegt),
  - Marke verhindert zweite Übernahme,
  - alte Speicher bleiben unverändert,
  - alter Export importierbar.
- **Test, dass die Shell keine Notes-Module importiert** (z. B. Import-Grenze prüfen).
- **Browser:** `dist/index.html` und `dist/notes.html` per `file://` öffnen, beide Themes, Gitarren-Eingabe einmal mit echtem Gerät oder Fake-Mikrofon (Chromium-Flags aus `AGENTS.md`).
- **Abnahme durch den Nutzer:** Er übt einen Tag im Toolkit, mit übernommenem Fortschritt.

### Dem Umsetzer überlassen

- Genaue Typen des Tool-Vertrags und des App-Kontexts.
- Wie die Persistenz die Zeilen-Stores der Tools anbindet (generisch in der Shell oder als Handle an das Tool).
- Was nach `src/shared/` kommt. Faustregel: nur, was Shell **und** ein Tool brauchen.
- Zuordnung der Zeit außerhalb von Tools (siehe Datensatz).
- `AGENTS.md` für das neue Repo (aus NoteLearners Fassung, um Shell und Tool-Vertrag erweitert).

## Entscheidungen von Claude (zur Prüfung)

1. Notennamen-Schreibweise ist eine gemeinsame Einstellung, keine von Notes.
2. Übungszeit- und Daten-Seite gehören der Shell. Gitarren-Seite bleibt bis Phase 4 bei Notes.
3. Notes' Unterrouten behalten ihre deutschen Namen (`karten`, `fortschritt`). Tool-IDs sind englisch (`notes`, `vibrato`, `bends`, `metronome`).
4. Toolkit und Einzelversion teilen sich denselben Speicher.
5. Keine PWA für `notes.html` in Phase 1.
6. Die Übernahme läuft genau einmal, gesichert durch eine Marke. Die alten Speicher werden nur gelesen.
