# Phase 5 Metronom: Protokoll

Plan: [2026-12-02-phase-5-metronome.md](2026-12-02-phase-5-metronome.md). Commits `6e53533..fd79fb9` auf `phase-3` (nicht gemergt).

## Entscheidungen beim Bauen

- **Rhythmus-Stufen:** `resizePatternLevels` lehnt auch ganze Zahlen außerhalb 0..3 ab (ein von Hand bearbeiteter Stand könnte 7 tragen). Kosten, falls falsch: keine, so eine Stufe klang nie.
- **Obergrenze 64:** Takte pro Schritt/Phase und Pausenschläge sind auf 64 begrenzt (das Original verlangte nur „positiv“). Das schützt die Größe der Practice-Folge. Kosten, falls falsch: eine Grenze.
- **pitchy-Lizenzhinweis:** `metronome.html` trägt ihn, weil jeder Build die Gitarren-Seite mit der Kalibrierung enthält.
- **Tap-Tempo:** wie im Original die letzten 8 Taps; eine Pause über 2 s beginnt eine neue Reihe.
- **Ein AudioContext:** einer für alle Besuche der Seite, erzeugt beim ersten Start (eine Nutzergeste).
- **Pfeiltasten in der Ramp:** ändern das Ziel-Tempo, wie im Original.
- **Test für blockiertes Audio:** nachgereicht, weil der Review Focus des Plans einen verlangt. Eine Mutationsprobe (ohne `showStopped`) lässt ihn fehlschlagen.
- **Startkachel:** zunächst „120 BPM · ♩ Viertel“ statt „Weiter: <Modus> <BPM>“ aus dem Spec. Auf Wunsch nachgezogen (`67ba660`): Der zuletzt gestartete Modus wird gespeichert, die Kachel zeigt „Weiter: Ramp 80 → 140 BPM“, und Kachel und Zifferntaste öffnen diesen Modus. Vor dem ersten Start bleibt „120 BPM · ♩ Viertel“.

## Abschluss-Review (opus), behoben mit Test (erst rot, dann grün)

- **Stopp:** Stopp und Seitenwechsel stoppen auch die schon geplanten Klicks (vorher klangen langsame Sechzehntel bis zu 3 s nach).
- **Leertaste nach Mausklick:** Nach einem Mausklick auf ein Rasterfeld startet die Leertaste die Wiedergabe statt das Feld zu ändern. Ein Button lässt nach Mausklick den Fokus los, und der ganze Rhythmus-Editor ist von Leertaste und Pfeilen ausgenommen (Regeln des Originals).
- **Speichern in einem anderen Tab:** Das baut eine Werkzeugseite nur neu, wenn sich ihr eigener Stand oder die Einstellungen geändert haben. Das laufende Metronom stoppt also nicht mehr, wenn Notes in einem anderen Tab speichert.
- **Liste fester Werte:** Eine offene Liste, von der man weggetabbt oder deren Seite man verlassen hat, blockiert die Tasten der Seite nicht mehr.
- **AGENTS:** spricht jetzt von fünf gebauten Dateien.

## Zurückgestellt (klein), nachgezogen am 2026-12-02

- **Klicks nach Hänger:** Verpasste Schläge werden übersprungen statt gesammelt nachzuklingen; das Raster bleibt an seinem Platz (player.test, erst rot, dann grün).
- **Übersetzungs-Typen:** Modi und Klänge sind gegen ihre Schlüssel typisiert, die Vorlagen-Namen über das deutsche Wörterbuch. Ein fehlender englischer Text lässt tsc scheitern (geprüft durch Löschen eines Eintrags); i18n.test prüft, dass jede Vorlage in beiden Sprachen einen Namen hat.
