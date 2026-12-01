# Inlay Sessions – Entscheidungen und Plan

Stand: 2026-12-01. Ergebnis der ersten Planungssitzung zum Zusammenführen der Gitarren-Apps.

> **Inlay Sessions** – guitar practice that measures, not judges.

## Ziel

Die bestehenden Gitarren-Übungs-Apps in einer Website bündeln: ein einheitliches Design, ein gemeinsamer Datensatz, gemeinsamer Code, von dem alle Tools profitieren. Neue Tools (z. B. ein Scale-Trainer) sollen leicht dazukommen.

## Ausgangslage

| | NoteLearner | Vibrato Coach | Metronome |
|---|---|---|---|
| Ordner | `C:\dev\git\NoteLearner` | `C:\dev\git\vibrato-bend-trainer` | `C:\dev\git\Metronome` |
| Stack | TS, Vite, Vitest, kein Framework | gleich | Vanilla JS, eine `index.html` (~5.300 Zeilen) |
| Umfang | ~14,5k Zeilen, ~460 Tests | ~6,3k Zeilen | 1 Datei, 37 Logik-Tests |
| Speicher | IndexedDB + localStorage, versioniert mit Migration | localStorage | localStorage |
| Design | Graphit + ein Pearl-Blue-Akzent | gleiche Tokens | 5 eigene Themes (Cascade Layers) |
| Live | `marxd262.github.io/NoteLearner` | – | `marxd262.github.io/Metronome` |

Beobachtungen:
- Vibrato Coach ist aus NoteLearner-Teilen gebaut. `core/practice.ts` und `ui/tracker.ts` sind Kopien und weichen schon um wenige Zeilen ab.
- Audio-Input, Pitch-Erkennung, Tuner und Gitarren-Einstellungen existieren doppelt (NoteLearner: eigenes YIN; Vibrato: `pitchy`).
- Ein Metronom gibt es doppelt: die eigene App und `drill/metronome.ts` in NoteLearner.

## Entscheidungen

1. **Stack bleibt:** TypeScript + Vite + Vitest, kein Framework, `vite-plugin-singlefile`.
   - Ein Framework würde Wochen Umbau kosten, ohne dass ein Tool mehr kann; die schweren Teile sind Audio, Timing und Canvas.
2. **Kein Server.** Alles läuft im Browser.
   - Ein Build erzeugt Dateien, die per `file://` (Doppelklick, offline) und auf GitHub Pages (zusätzlich als PWA) laufen.
   - Ein Server wird erst bei Sync zwischen Geräten oder Konten nötig; bis dahin gibt es Export/Import.
3. **Ein Repo statt getrennter Repos mit späterem Mergen.**
   - Getrennte Repos würden geteilten Code auseinanderlaufen lassen (passiert schon bei Vibrato); Merges würden zu Portierungen.
   - Trotzdem ist jedes Tool einzeln entwickel-, test- und baubar.
   - Lässt sich später mit `git subtree split` umkehren.
4. **Struktur:**
   ```
   src/shell/     Router, Startseite, Theme, i18n-Basis, Store, Übungszeit
   src/shared/    Audio-Input, Pitch, Tuner, Click-Engine, Griffbrett, Notennamen, UI-Bausteine
   src/tools/<tool>/
   ```
   - Jedes Tool meldet sich an mit: id, Titel, Icon, Routen, Texte, Datenbereich + Migration.
   - Neues Tool = Ordner + Eintrag in der Registry.
5. **Build:** `toolkit.html` plus je eine Einzeldatei pro Tool (z. B. `notelearner.html`).
6. **NoteLearner ist die Basis.** Es ist das reifste Projekt: Tests, CI, PWA, versionierter Store mit Migration.
7. **Metronom wird im Toolkit neu gebaut.**
   - Gleiche Funktionen wie die alte App, im gemeinsamen Graphit-Design.
   - Das alte Repo bleibt unverändert als Referenz; seine Tests und das README dienen als Spezifikation.
8. **Alte NoteLearner-URL bleibt vorerst wie sie ist.**
   - Später kann dort die Einzelversion aus dem Toolkit laufen.
   - Bis dahin wird die alte Version eingefroren; entwickelt wird nur im Toolkit.
   - Das Toolkit **kopiert** alte Daten beim ersten Start (gleicher Origin `marxd262.github.io`), statt sie zu verschieben.
   - Fortschritt wird nie stillschweigend verworfen.
9. **Name: Inlay Sessions.**
   - Tools: **Inlay Notes**, **Inlay Vibrato Coach**, **Inlay Bend Coach**, **Inlay Metronome**.
   - Vibrato Coach und Bend Coach sind zwei getrennte Tools: die Messtechnik (Pitch-Tracking, Analyse, Kalibrierung) wandert nach `shared/`, jedes Tool bekommt eigene Übungen, freies Spielen und Fortschritt; der heutige Kurs wird nach Themen aufgeteilt.
   - Hintergrund: ein Rückzugsort zum Üben (Woodshed-Gedanke) mit Werkzeugen, die präzise messen und wie ein Spiegel zeigen; üben muss man selbst.
   - Das Design passt zum Namen: graphitfarbenes Griffbrett mit einem Perlmutt-Akzent.
10. **Repo-Ordner:** `C:\dev\git\inlay-sessions`, Pages-URL `marxd262.github.io/inlay-sessions`.

## Phasenplan

| Phase | Inhalt | Grobe Schätzung |
|---|---|---|
| 0 | Vorbereitung: offene Fragen klären | ½ Tag |
| 1 | NoteLearner mit History übernehmen, Shell + Tool-Registry herauslösen, Multi-Build + CI. Abnahme: alle Tests grün, NoteLearner verhält sich wie vorher (`file://` und Pages) | 2–3 Tage |
| 2 | Gemeinsamer Store: geteilte Einstellungen (Sprache, Theme, Audiogerät, A4, Kalibrierung, Übungszeit) + Bereich pro Tool, Migration alter Daten | 1–2 Tage |
| 3 | Vibrato Coach einziehen, Messtechnik nach `shared/`, kopierte Teile durch gemeinsame ersetzen. Bend Coach als Gerüst auf derselben Messtechnik | 2–3 Tage, plus eigene Bend-Übungen (Inhalt noch offen) |
| 4 | Audio vereinheitlichen: eine Engine, ein Tuner, eine Gitarren-Seite. YIN vs. `pitchy` per Messung mit den vorhandenen Testsignalen entscheiden | 2–4 Tage |
| 5 | Metronom neu bauen; gemeinsame Click-Engine auch für NoteLearners Drill und Vibratos Clicks | 3–6 Tage |
| 6 | Scale-Trainer als Probe: neues Tool = Ordner + Registry-Eintrag | – |

Die Schätzungen sind grob und gehen von Arbeit mit KI-Unterstützung aus. Am unsichersten sind Phase 4 und 5.

## Offene Fragen

- Aufteilung Vibrato Coach / Bend Coach. Befund (`src/exercises/config.ts`): Es gibt 13 umgesetzte Übungen, alle aus einem Vibrato-Kurs. Bends kommen nur in Abschnitt 4 vor (`bend_top`, `bend_half_high`, `bend_release`), und alle drei sind Vibrato auf einem Bend. Reine Bend-Übungen gibt es noch nicht; die Messung dafür (Reach, Overshoot, Hold, Release, Landing) ist vorhanden. Der Bend Coach ist also weniger eine Aufteilung als ein neues Tool auf vorhandener Messtechnik.
  - **Entschieden:** Abschnitt 4 bleibt im Vibrato Coach. Die Bend-Übungen und ihre Zielwerte entwerfen wir selbst (z. B. Bend auf Zielton ½/1/1½, Halten, Zurücklassen, Pre-Bend, Unison-Bend, freies Spielen mit Bend-Messung). In Phase 3 entsteht das Gerüst mit 2–3 Übungen, weitere folgen später.
- Vor dem Umbau prüfen: Verhalten von `file://`-Speicher in Firefox und Safari; Multi-Build mit `vite-plugin-singlefile` (ein Lauf pro Datei).
- Nicht geprüft: ob die Namen als App, Marke oder Domain schon vergeben sind.
