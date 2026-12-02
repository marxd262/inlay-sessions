# Phase 5: Inlay Metronome – Design

Quelle: `C:\dev\git\Metronome` @71f040f (eine Datei `index.html`, Logik zwischen `LOGIC-BEGIN`/`LOGIC-END`, Specs in `docs/superpowers/specs`). Das alte Repo bleibt unverändert als Referenz.

## Vom Nutzer entschieden (2026-12-02, „passt“)

1. **Umfang:** alle Funktionen wie im Original, im Toolkit-Design. Die fünf eigenen Themes entfallen; das Toolkit hat Hell/Dunkel/System.
2. **Alte Einstellungen:** einmalige Übernahme von `guitarMetronomeSettings` (localStorage, gleicher Ursprung `marxd262.github.io`), nur lesen – wie bei NoteLearner.
3. **Gemeinsame Klick-Engine:** Das Metronom baut sie, der Vibrato Coach steigt mit um (sein Klang bleibt). Notes' Drill bleibt bei seinen eigenen Klicks, bis er an der Gitarre getestet ist.
4. **Übungszeit:** drei Bereiche – Metronom, Ramp, Practice.
5. **Seite verlassen:** Das Metronom stoppt beim Verlassen seiner Seite (wie heute). Weiterlaufen im Hintergrund ist eine spätere Idee.

## Funktionsumfang (wie im Original)

- **Modi** (Routen `#/metronome`, `#/metronome/ramp`, `#/metronome/practice`; jeder Modus ein Übungszeit-Bereich `metronom`/`ramp`/`practice`):
  - **Metronom:** BPM (20–400) und „% vom Tempo“ (50–150).
  - **Ramp:** Start- und Ziel-BPM, Schritt in % oder festen BPM, alle N Takte; hält am Ziel, läuft weiter.
  - **Practice:** Wechsel langsam → Pause → schnell → Pause; Grund-BPM (schnell), Tempo-Abstand in % (10–90), Takte pro Phase, Pausenlänge in Schlägen; Anzeige SLOW · BREAK · FAST · BREAK mit der aktuellen Phase.
- **Rhythmus-Editor** (geteilt von allen Modi): Vorlage (15), Schläge (1–64), Unterteilung (1–64), Raster mit vier Stufen pro Feld (stumm, leise, normal, betont); Klick = weiter, Shift-Klick = zurück, Pfeiltasten im Raster; ein-/ausklappbar.
- **Kopfzeile:** Klang (Click, Beep, Wood Block), Einzählen (0–16 Schläge), Lautstärke.
- **Bühne:** große BPM-Anzeige (beim Einzählen der Countdown), Schlag-Punkte, Blitz auf dem Schlag, Ramp-/Practice-Anzeige, Start/Stopp, Hinweis, wenn Audio nicht startet.
- **Eingaben:** Stepper (−5, −1, Wert, +1, +5), Schieberegler, Schnellauswahl gängiger Werte, Tap-Tempo für das BPM-Feld des Modus.
- **Tastatur:** Leertaste startet/stoppt (nicht in Eingabefeldern oder im Raster), Pfeil hoch/runter ändert das Haupt-Tempo (Shift: ±5).
- **Timing:** Web-Audio-Lookahead (25 ms Timer, 100 ms Vorausplanung), Klangdauer 50 ms, Gain-Stufen 0,4/0,7/1,0 (wie im Original).

## Bauweise (Claudes Entscheidungen)

- **Gemeinsame Klick-Engine** `src/shared/clicks/`:
  - `schedule(ctx, next, onEvent)`: der Lookahead-Planer (beide Apps nutzen denselben Algorithmus).
  - `voice(ctx, time, { hz, gain, durSec, type })`: ein Klick.
  - Vibratos `shared/measure/clicks.ts` baut darauf, Klang und Timing bleiben gleich.
- **Logik** `src/tools/metronome/core/logic.ts`: der Logikblock nach TypeScript übertragen; die alten Logik-Tests ziehen mit um (ohne die Theme-Tests).
- **Abspielen** `core/player.ts`: Start/Stopp, Einzählen, Ramp- und Practice-Laufzeit, Rückmeldung pro Schlag an die Seite. Ohne DOM, mit einem Fake-Audio-Context testbar.
- **Daten:** nur Einstellungen (kv), keine Zeilen-Speicher: `{ sound, volume, countInBeats, pattern, patternEditorOpen, metronome, ramp, practice }`.
- **Allgemeine Bausteine** in `shared`: Stepper mit Schnellauswahl (Toolkit hat noch keinen). Metronom-eigene Teile in `src/tools/metronome/styles.css`, auf `[data-tool="metronome"]` begrenzt.
- **Einzeldatei** `metronome.html`; Startkachel „Weiter: <Modus> <BPM>“.
- **Texte** de und en; Werkzeugname „Inlay Metronome“.

## Nicht Teil von Phase 5

- Notes' Drill auf die gemeinsame Klick-Engine (nach dem Gitarren-Test).
- Metronom im Hintergrund über die Übungsleiste.
