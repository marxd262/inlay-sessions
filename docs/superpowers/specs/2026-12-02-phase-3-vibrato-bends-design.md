# Phase 3: Inlay Vibrato Coach, Inlay Bend Coach und gemeinsame Eingabe – Design

Stand: 2026-12-02. Grundlage: [Entscheidungen](../../design/2026-12-01-inlay-sessions-entscheidungen.md), [Phase 1](2026-12-01-phase-1-shell-design.md), [Rahmen-Ausbau](2026-12-01-rahmen-ausbau-design.md). Quelle des Vibrato Coach: `C:\dev\git\vibrato-bend-trainer` (Commit `5c953e8`).

## Absicht

Zwei neue Werkzeuge in Inlay Sessions:

- **Inlay Vibrato Coach:** der bisherige Vibrato Coach mit seinem Kurs (13 umgesetzte Übungen), Frei spielen und Fortschritt.
- **Inlay Bend Coach:** ein reines **Messwerkzeug** für Bends, ohne Übungen (vom Nutzer so entschieden).

Dazu wird die **Eingabe gemeinsam**: Ein Gerät wird einmal geöffnet und versorgt alle Werkzeuge. Die **Auswertungen bleiben getrennt**: Notes' Noten-Erkennung auf der einen Seite, die Messschicht für Vibrato und Bends auf der anderen (vom Nutzer so entschieden). Die Kalibrierung gehört dem Rahmen.

```
                 gemeinsame Eingabe (src/shared/audio)
     Gerät öffnen · Kanal · Pegel · Analyser · lückenlose Aufnahme
                 Kalibrierung (Allgemein › Gitarre)
                 /                              \
   Noten-Erkennung (Notes, unverändert)    Messschicht (src/shared/measure)
                |                              /              \
          Inlay Notes                Inlay Vibrato Coach   Inlay Bend Coach
```

## Ziele

1. **Gemeinsame Eingabe.** Eine Geräteöffnung liefert
   - Notes' heutige Schnittstelle `AudioInput` (Analyser pro Kanal, `read(channel, out)`) technisch unverändert,
   - und daneben die lückenlose Aufnahme des gewählten Kanals (Vibratos `onChunk`-Strom) für die Messschicht.
2. **Messschicht** `src/shared/measure/`: Vibratos Tonhöhen-Verfolgung, Analyse (Vibrato und Bend), Parameter, Notenhilfen, Klicks, Timing/Kalibrierungslogik, Testsignale, mit ihren Tests.
3. **Kalibrierung im Rahmen.**
   - Werte: Anschluss DI/Mikrofon, Rauschboden, Latenz, Übersprechen (gemessen ja/nein), A4.
   - Sie werden gemeinsame Einstellungen und ein Abschnitt „Kalibrierung“ auf `#/gitarre`.
4. **Inlay Vibrato Coach** als Werkzeug `vibrato`:
   - Start, Übungen, Übung, Frei spielen, Fortschritt (Übungen + Übungszeit über `practiceView`).
   - Seine Übungszeit-, Daten- und Gitarren-Seiten entfallen zugunsten von „Allgemein“.
5. **Inlay Bend Coach** als Werkzeug `bends`: eine Messseite.
   - Ziel in der Werkzeugleiste: ½ / 1 / 1½ / 2 Töne, die Wahl bleibt gespeichert.
   - Gemessen wird gegen das gewählte Ziel. Zusätzlich zeigt die Tabelle den tatsächlich erreichten Schritt (Variante C, vom Nutzer gewählt).
6. **Einzelversionen** `vibrato.html` und `bends.html` neben `index.html` und `notes.html`.

## Nicht-Ziele

- Keine Bend-Übungen und kein Bend-Kurs.
- Keine Vereinigung der Tonhöhen-Erkennung: Notes behält YIN, Anschlag und Gate; die Messschicht behält `pitchy`.
- Keine Übernahme alter Vibrato-Daten (vom Nutzer so entschieden).
- Keine inhaltlichen Änderungen an Vibratos Übungen, Zielwerten oder Bewertung.
- Kein Verlauf der Bend-Messungen über die Sitzung hinaus (siehe Entscheidungen von Claude).

## Anti-Ziele

- Notes' Gitarren-Antworten oder Drill-Timing verschlechtern sich. Der Nutzer hat sie gerade am echten Gerät bestätigt.
- Ein Werkzeug importiert aus einem anderen. Die Grenze ist `src/tools/<a>` ↛ `src/tools/<b>`; Rahmen und `shared` importieren keine Werkzeuge.
- Kalibrierung oder Geräteeinstellung liegen doppelt.
- Das Mikrofon bleibt offen, obwohl keine Seite es braucht.

## Randbedingungen

- Wie bisher: TypeScript, Vite, Vitest, kein Framework, alles per `file://`, Design-Regeln aus `AGENTS.md`, Texte de + en.
- **Neue Abhängigkeit `pitchy` 4.1.0 (MIT)**: Sie kommt aus dem Vibrato Coach mit. Ihr Lizenzhinweis (und der von `fft.js`) gehört in die gebauten HTML-Dateien, wie in Vibratos `index.html`.
- **AudioWorklet** wird aus einer `data:`-Adresse geladen (funktioniert per `file://`; eine Blob-URL lehnt Edge dort ab, Stand 2026-12-14). Wo Worklets fehlen, gibt es den ScriptProcessor-Rückfall, wie im Vibrato Coach heute.
- Das Datenformat bleibt `Whole` Version 1. Neue gemeinsame Felder werden Feld für Feld normalisiert, mit Standardwerten.

## Ansätze

| Ansatz | Inhalt | Bewertung |
|---|---|---|
| A: Vibrato wie er ist, Bends borgt bei Vibrato | Eigene Aufnahme, Messtechnik und Kalibrierung im Vibrato-Ordner | Verworfen: Werkzeug hängt an Werkzeug, Kalibrierung nicht im Rahmen |
| B: Gemeinsame Messschicht, Eingabe von Notes getrennt | Wie gewählt, aber Notes öffnet das Gerät weiter selbst | Nicht gewählt: zwei Arten, das Gerät zu öffnen, bis Phase 4 |
| **C (gewählt, abgewandelt):** Gemeinsame Eingabe, getrennte Auswertungen | Eine Geräteöffnung für alle; Noten-Erkennung und Messschicht bleiben getrennte Bausteine | Vom Nutzer gewählt: saubere Schichten sofort, kein Eingriff in Notes' Erkennung |

Bauweise der gemeinsamen Eingabe (Claudes Vorschlag, vom Nutzer bestätigt): Die Geräteöffnung baut **beides** auf demselben `AudioContext` und `MediaStream`:
- die Analyser pro Kanal wie in Notes' `openInput` heute, für `read()` und die Pegel,
- den Aufnahme-Knoten des gewählten Kanals für die Messschicht.

Notes' Lese-Weg bleibt damit technisch derselbe.

## Design

### Gemeinsame Eingabe (`src/shared/audio/`)

- `openInput` wird zur gemeinsamen Geräteöffnung. Sie liefert ein `AudioInput` wie heute (alle Felder und `read` unverändert) plus:
  - `onChunk(listener): () => void`: lückenlose Blöcke `{ samples, frame }` des gewählten Kanals (Vibratos `Chunk`).
  - `setChannel(channel: number)`: welcher Kanal aufgenommen wird; `read(channel, …)` bleibt für jeden Kanal möglich.
  - `ctx` / Zeitbasis: was die Messschicht für Klicks und Latenz braucht (Vibratos `engine.ctx`).
- Gleiche Optionen wie heute bei beiden: Sprachfilter aus, bis zu 32 Kanäle, Fehlerarten (`InputError`) unverändert.
- Der Aufnahme-Knoten wird erst erzeugt, wenn sich jemand für `onChunk` anmeldet. Notes allein verhält sich damit exakt wie heute.
- **Lebensdauer:** Eine gemeinsame Instanz.
  - Seiten, die die Gitarre nutzen, melden sich an und wieder ab.
  - Wechseln sie direkt zwischen solchen Seiten, auch zwischen Werkzeugen, bleibt das Gerät offen.
  - Ist keine solche Seite mehr offen, wird es geschlossen.
  - Notes' heutiges „öffnen beim Betreten, schließen beim Verlassen“ wird so zu Anmelden und Abmelden. Der Rest von Notes merkt davon nichts.
- Vibratos `Engine`-Klasse entfällt. Ihre Teile (Pegel-Spitzen, Stille-Zeit, Rückfall ohne Worklet) leben in der gemeinsamen Eingabe oder als dünner Adapter in der Messschicht.

### Messschicht (`src/shared/measure/`)

- Aus dem Vibrato Coach, inhaltlich unverändert:
  - `dsp/tracker.ts`, `analysis.ts`, `params.ts`, `notes.ts`, `stats.ts`, `timing.ts`, `test-signals.ts`, `cases.ts` (mit `choose-params`), dazu `audio/clicks.ts`,
  - die gemeinsamen Teile von `ui/live.ts` (Kurve, Live-Darstellung) und `ui/input-ui.ts` (Eingabezeile mit Pegel, Gate-Schwelle und kleinem Stimmgerät),
  - alles mit seinen Tests.
- Was nur Vibrato betrifft (Übungen, Bewertung, Trend, Erklärtexte), wandert nach `src/tools/vibrato/`.
- `npm run sweep` (Parameter-Suche) bleibt als Skript erhalten und zeigt auf den neuen Pfad.

### Kalibrierung im Rahmen

- **Gemeinsame Einstellung** `shared.settings.calibration`:
  - `{ inputType: "di" | "mic", floorRms: number | null, latencySec: number | null, bleed: { startSec, endSec } | null, bleedMeasured: boolean, a4: number }`,
  - normalisiert wie im Vibrato Coach heute (A4 430–450, Standard 440; Latenz −1…1 s).
- **`#/gitarre`** bekommt unter dem heutigen Inhalt einen Abschnitt „Kalibrierung“ aus Vibratos Gitarren-Seite:
  - Anschluss (DI/Mikrofon),
  - Rauschboden messen,
  - Latenz messen (8 Klicks),
  - Übersprechen messen (nur Mikrofon),
  - A4.
- Gerät und Kanal kommen aus `shared.settings.input`. Vibratos eigene Gerätewahl entfällt.
- Die Bewertungs-Toleranzen des Kurses (`nearMissMargin`, `tuningTolCents`) bleiben Einstellungen des Vibrato Coach, auf seiner Übungsseite bzw. in seinem Teil.
- Notes nutzt A4 vorerst nicht (rechnet weiter mit 440 Hz). Das bleibt unverändert und ist ein Punkt für Phase 4.

### Inlay Vibrato Coach (`src/tools/vibrato/`, id `vibrato`)

| Route | Seite (aus dem Vibrato Coach) | Übungszeit-Bereich |
|---|---|---|
| `#/vibrato` | Start (ohne Sprache/Design, mit „← Inlay Sessions“) | other |
| `#/vibrato/uebungen` | Übungsliste | uebungen |
| `#/vibrato/uebung/<id>` | Übung | uebungen |
| `#/vibrato/frei` | Frei spielen | frei |
| `#/vibrato/fortschritt` | Fortschritt › Übungen | other |
| `#/vibrato/fortschritt/zeit` | Fortschritt › Übungszeit (`practiceView`) | other |

- Bereichsnamen: Übungen, Frei spielen (de) / Exercises, Free play (en).
- Kachel-Zusammenfassung: die nächste offene Übung („Weiter: 2.1 Tempoleiter“), sonst „Alle Übungen bestanden“.
- **Datenteil:** `{ settings: { inARow, nearMissMargin, tuningTolCents }, attempts: StoredAttempt[] }`.
  - IndexedDB: Einstellungen als Werte, Läufe als Zeilen im Speicher `vibrato.attempts` (neu, `DB_VERSION` +1).
  - Normalisierung wie Vibratos `normalize` heute.
- Texte: Vibratos `i18n.ts` ohne die Teile, die der Rahmen übernimmt (Übungszeit, Daten, Gitarre/Kalibrierung, Sprache/Design). Die Kalibrierungstexte ziehen in die Shell-Texte.

### Inlay Bend Coach (`src/tools/bends/`, id `bends`)

- **Eine Seite** `#/bends`, aufgebaut wie Vibratos „Frei spielen“:
  - Werkzeugleiste mit **Ziel ½ / 1 / 1½ / 2 Töne** (100/200/300/400 Cent), gespeichert im Datenteil `{ targetCents }`, Standard 1 Ton (200 Cent).
  - Eingabezeile aus der Messschicht.
  - Groß der klingende Ton, darunter die Kurve mit Zielband.
  - Eine Tabelle gemessener Bends, neuester oben.
- **Ablauf pro Bend:**
  - Ausgangston = die stabile Tonhöhe der ersten 100 ms nach dem Anschlag (wie Vibratos `freeReference`).
  - Gemessen wird mit `bend(contour, { attackTime, bendCents: targetCents, … })`.
- **Spalten:**
  - Ausgangston,
  - Ziel,
  - **erreichter Schritt** (der nächste halbe Ton zur gehaltenen Höhe, z. B. „1 Ton, −35 c“),
  - Zeit bis zum Ziel (ms),
  - Überschießen (c),
  - Halten (Streuung in c, Vibrato oben ja/nein),
  - Zurücklassen,
  - Landung (c gegen den Ausgangston).
- Wird das Ziel nicht erreicht, steht dort „nicht erreicht“ und der höchste Punkt in Cent.
- Übungszeit-Bereich `messen`, Bereichsname „Messen“ / „Measure“.
- Die Tabelle gilt für die Sitzung (beim Verlassen der Seite leer). Kein Verlauf, keine Zeilen-Speicher.

### Einzelversionen und Build

- `vibrato.html` und `bends.html` mit eigenen Einstiegen (`standalone: true`).
- Der Build erzeugt vier Dateien; `check:file` prüft alle vier.
- Der Lizenzhinweis für `pitchy` und `fft.js` steht in jeder HTML-Datei, die die Messschicht enthält.

### Tests und Abnahme

- **Notes unverändert:**
  - Alle Notes-Tests laufen ohne inhaltliche Änderung gegen die gemeinsame Eingabe.
  - Nur Aufrufe zum Öffnen/Schließen werden auf Anmelden/Abmelden umgestellt, falls nötig.
- **Gemeinsame Eingabe:**
  - ohne `onChunk`-Anmeldung kein Aufnahme-Knoten;
  - mit Anmeldung lückenlose Blöcke des gewählten Kanals;
  - Kanalwechsel;
  - Rückfall ohne Worklet;
  - Anmelden/Abmelden hält das Gerät offen bzw. schließt es.
- **Messschicht:** die Vibrato-Tests umgezogen (DSP-Fälle, Bewertung, Trend, Erklärtexte, Übungszeit).
- **Kalibrierung:**
  - Normalisierung der gemeinsamen Werte;
  - der Abschnitt auf `#/gitarre` misst und speichert in `shared.settings.calibration`.
- **Bend Coach** mit synthetischen Bends aus den Testsignalen:
  - erreicht/nicht erreicht,
  - Überschießen,
  - erreichter Schritt bei Ziel 1 Ton und 35 c zu tief → „1 Ton, −35 c“,
  - Ziel gespeichert.
- **Vibrato als Werkzeug:**
  - Routen, Bereiche, Kachel,
  - Läufe über `ShellDb` (Zeilen-Speicher `vibrato.attempts`).
- **Grenze:** `boundary.test.ts` um „kein Werkzeug importiert ein anderes“ erweitern.
- **Browser per `file://`, beide Themes, simuliertes Mikrofon:**
  - Karten antworten auf eine gezupfte Note über die gemeinsame Eingabe;
  - Vibrato „Frei spielen“ zeigt eine Vibrato-Zeile;
  - Bend Coach misst einen synthetischen Bend;
  - Wechsel Notes → Vibrato hält das Gerät offen.
- **Abnahme durch den Nutzer** mit dem Helix: Karten und Drill wie bisher, Vibrato frei, Bend Coach.

### Dem Umsetzer überlassen

- Genaue Dateiaufteilung zwischen `src/shared/measure/` und `src/tools/vibrato/`.
- Wie Anmelden/Abmelden technisch aussieht (Zähler, Handle).
- Ob die Eingabezeile der Messschicht Notes' Pegel-/Gate-Baustein (`gate-meter.ts`) wiederverwendet.

## Entscheidungen von Claude (zur Prüfung)

1. **Gemeinsame Eingabe** baut Analyser (für Notes) und Aufnahme (für die Messschicht) auf einer Geräteöffnung. Die Aufnahme entsteht erst, wenn sie gebraucht wird.
2. **Gerät offen halten** nur, solange eine Seite es braucht. Ein Wechsel zwischen Gitarren-Seiten, auch zwischen Werkzeugen, öffnet es nicht neu.
3. **Kalibrierung** (DI/Mikrofon, Rauschboden, Latenz, Übersprechen, A4) wird gemeinsam. Die Bewertungs-Toleranzen bleiben beim Vibrato Coach.
4. **Notes nutzt A4 vorerst nicht.**
5. **Bend Coach:** Ausgangston aus den ersten 100 ms, Standard-Ziel 1 Ton, Tabelle nur für die Sitzung, kein Verlauf.
6. **Einzelversionen** `vibrato.html` und `bends.html` kommen dazu.
7. **Vibrato-Kachel** zeigt die nächste offene Übung.
