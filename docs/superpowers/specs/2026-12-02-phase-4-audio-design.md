# Phase 4: Audio vereinheitlichen – Stand und Entscheidung zur Tonerkennung

Phasenplan (`docs/design/2026-12-01-inlay-sessions-entscheidungen.md`): „eine Engine, ein Tuner, eine Gitarren-Seite. YIN vs. `pitchy` per Messung mit den vorhandenen Testsignalen entscheiden“; dazu aus Phase 3: Notes nutzt A4.

## Schon erledigt

- **Eine Geräteöffnung** für alle Werkzeuge (Phase 3, `shared/audio/hub.ts`).
- **Eine Gitarren-Seite** `#/gitarre` mit Test, Tuner und Kalibrierung; Vibratos eigene Seite ist entfallen.
- **Ein kleiner Tuner** im Aussehen (`.tuner`, `.tuner-compact`).
- **A4 für Notes** (Commit „note recognition follows the shared concert pitch A4“): Karten, Drill und die Gitarren-Seite benennen Töne und Cent gegen `shared.settings.calibration.a4`. Bei 440 Hz ändert sich nichts.

## Offen: eine Tonerkennung

Heute erkennen zwei Verfahren die Tonhöhe:
- Notes (Karten, Drill, Gitarren-Seite) mit **YIN** (`shared/audio/pitch.ts`), 2048 Samples Fenster.
- Vibrato und Bends mit **pitchy** (McLeod, `shared/measure/tracker.ts`), 1851 Samples bei 48 kHz.

### Messung (`npm run compare:pitch`, `src/shared/audio/compare-detectors.test.ts`)

Aufbau:
- 10 Töne von E2 bis E6, als gezupfte Saite (Karplus-Strong) und als Sägezahn, mit Rauschen −40 und −20 dB.
- Alle 16 ms ein Frame, wie Notes den Eingang liest. Ein Ton gilt nach 3 gleichen Frames als erkannt, wie in Notes.
- Jedes Verfahren mit seinem eigenen Fenster.

| Verfahren | Signal | Erkannt nach (Median / max) | Richtige Frames | Medianfehler | Fehltreffer im Rauschen (Frames / stabile Töne) | Rechenzeit pro Frame |
|---|---|---|---|---|---|---|
| YIN | gezupft −40 dB | 79 / 95 ms | 84–100 % | 0,01 c | 0 % / 0 | ≈ 1,7 ms |
| pitchy | gezupft −40 dB | 59 / 75 ms | 93–100 % | 0,02 c | 12 % / 0 | ≈ 0,06 ms |
| YIN | gezupft −20 dB | 79 / 95 ms | 27–100 % | 0,42 c | 0 % / 0 | ≈ 1,7 ms |
| pitchy | gezupft −20 dB | 59 / 75 ms | 35–100 % | 0,31 c | 12 % / 0 | ≈ 0,1 ms |
| YIN | Sägezahn −40 dB | 63 / 79 ms | 100 % | 0,36 c | 0 % / 0 | ≈ 2,4 ms |
| pitchy | Sägezahn −40 dB | 43 / 59 ms | 100 % | 0,32 c | 12 % / 0 | ≈ 0,1 ms |

Lesart:
- **pitchy erkennt etwa 20 ms früher.** Gleichzeitig ist es mindestens so genau und braucht etwa ein Zwanzigstel der Rechenzeit; das zählt auf Handys und älteren Laptops.
- **Einzelne Fehltreffer im Rauschen:** pitchy meldet in reinem Rauschen in einzelnen Frames einen Ton. Keiner davon wird zu einem stabilen Ton, und Notes' Gate (−50 dB) filtert leises Rauschen ohnehin vorher.
- **Grenzen der Messung:** synthetische Signale, keine echte Gitarre. Die Zahlen zeigen die Richtung, nicht das Verhalten am Helix.

### Empfehlung (Claudes Vorschlag; Schritte 1 und 2 umgesetzt, Schritt 3 wartet auf den Vergleich)

1. **Umschalter:** In Notes' `NoteTracker` kommt ein Umschalter für das Verfahren (YIN oder pitchy). Gate, die 3-Frame-Stabilität und die Antwortlogik bleiben unverändert; ausgetauscht wird nur die Funktion, die aus einem Puffer die Frequenz liest.
2. **Vergleich am Helix:** Auf `#/gitarre` lassen sich beide Verfahren vergleichen, mit der vorhandenen Anzeige „Erkannt nach … ms“. Standard bleibt YIN.
3. **Umstellen erst nach dem Vergleich:** Erst wenn pitchy am Helix mindestens gleich gut ist, wird es der Standard. YIN entfällt dann.

Damit bleibt Notes' Erkennung geschützt, bis der Vergleich an der echten Gitarre vorliegt (Entscheidung aus Phase 3: „Noten-Erkennung und Messschicht vorerst getrennt“).

### Nicht Teil von Phase 4

- **Click-Engine:** kam mit Phase 5 für Metronom und Vibrato; der Drill folgte am 2026-12-02 (`schedule()` mit 1,5 s Vorlauf, `voice()`).
- **Antwortstimme in Notes:** spielte zunächst weiter bei 440 Hz. Nachgezogen am 2026-12-02: Sie folgt jetzt ebenfalls A4 (`renderNote(…, a4)`, die Stimme liest A4 bei jedem Ton).

## Umgesetzt: der Umschalter

- Einstellung `shared.settings.input.detector` (`"yin"` | `"pitchy"`, Standard `"yin"`).
- `#/gitarre` hat die Auswahl „Erkennung“; ein Wechsel startet die Reihe „Erkannt nach“ neu.
- Karten und Drill nutzen dieselbe Einstellung.
- `NoteTracker` tauscht nur die Funktion, die die Frequenz liest (`yin` oder `mcleod` in `shared/audio/pitch.ts`).

## Ergebnis des Vergleichs am Helix (2026-12-02)

- Beide Verfahren erkennen alle Töne; pitchy war im Test 30 ms schneller („im Drill merkt man das nicht“) und kam mit dem einen Problemton etwas besser zurecht.
- Problemton: F#2 (tiefe E-Saite, 2. Bund) sprang bei beiden zwischen F#2 und F#4 hin und her, also auf den 4. Oberton. Behoben im `NoteTracker`: Solange ein Ton klingt (kein neuer Anschlag, keine Stille), bleibt eine Lesung mit gleichem Tonnamen in anderer Oktave beim schon erkannten Ton. Grenze: Ein Slide über genau eine Oktave ohne neuen Anschlag bleibt in der alten Oktave.
- Entscheidung des Nutzers: **pitchy ist der Standard** (`"pitchy"` bei neuen und bei Ständen ohne Einstellung). YIN bleibt vorerst als Auswahl auf `#/gitarre`, statt wie oben geplant zu entfallen.
