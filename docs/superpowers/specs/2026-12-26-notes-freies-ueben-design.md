# Notes: Freies Üben

Stand: 2026-12-26. Kleine Änderung, kurzes Design.

## Warum

Ein Nutzer möchte mehr Noten auf einmal, statt langsam geführt zu werden. Karten und Täglicher Check leben aber gerade davon, dass neue Karten nach und nach kommen. Darum bekommt Inlay Notes einen weiteren Modus, in dem man selbst wählt, was gefragt wird, und der die Sperre umgeht.

## Ziel

- Oben eine Filterbox für Töne und Saiten. Gefragt wird jede passende Karte, auch eine gesperrte.
- Karten, Schwachstellen und Täglicher Check verhalten sich wie bisher.

## Nicht-Ziele

- Kein Bundfilter: Das Griffbrett geht hier nur bis Bund 12.
- Keine Filter in den anderen Modi, keine gespeicherten Filter-Vorlagen.
- Keine Änderung an Freischaltregel, Kartengewichten und FSRS.

## Bauwege

| | Weg | Abwägung |
|---|---|---|
| **gewählt** | Eigener Modus auf der bestehenden Kartenseite (`sessionPage`) | Gitarre, Ton, Zielzeiten und Kartentypen kommen mit; dafür eine sechste Kachel |
| | Schalter „auch Gesperrte“ in Karten | Keine Kachel, aber „nächste Karte“ und „diese bremsen“ ergeben ohne Führung keinen Sinn |

## Vom Nutzer entschieden

- Ein eigener Modus mit Filterbox oben: bestimmte Töne, Saiten, alle Ganzen, alle Halben, alle.
- Antworten zählen für den Lernstand, der Modus schaltet aber nichts frei.

## Was daraus folgt

- Was frei geübt schon sitzt, holt Karten nach: Sitzen alle freien Karten, kommt pro Antwort eine neue dazu.
- Der Check fragt weiter nur freigeschaltete Karten. Wer nur frei übt, bekommt dort kaum etwas.
- Startseite und Fortschritt zeigen weiter den geführten Weg. Gesperrte Karten bleiben dort grau, ihre Werte stehen im Popup.

## Meine Entscheidungen (zum Prüfen)

**Filterbox** (immer sichtbar, über den Karten)

```
Töne     [ Alle | Stammtöne | Halbtöne ]
         C  C♯/D♭  D  D♯/E♭  E  F  F♯/G♭  G  G♯/A♭  A  A♯/B♭  B
Saiten   [ Alle ]  6  5  4  3  2  1                    30 Karten
```

- „Ganze“ sind die Stammtöne (C D E F G A H), „Halbe“ die fünf Töne mit Vorzeichen. Die Namen folgen der eingestellten Schreibweise.
- Die Schnellwahl setzt die einzelnen Töne und ist hervorgehoben, wenn die Auswahl genau ihr entspricht. Jeder Ton und jede Saite lässt sich einzeln an- und abwählen; der letzte Ton und die letzte Saite bleiben an.
- Vorgabe: alle Töne, alle Saiten. Der Filter wird in den Notes-Einstellungen gespeichert und beim Laden geprüft; Ungültiges fällt auf die Vorgabe zurück.
- Rechts steht, wie viele Karten der gewählten Kartentypen passen. Auch die Zahlen im Kartentyp-Menü zählen hier passende statt freie Karten.
- Zone und Alle Stellen passen nur, wenn alle ihre Stellen auf gewählten Saiten liegen. Alle Stellen braucht also alle sechs Saiten.
- Passt keine Karte, sagt die Seite das und nennt, was zu ändern ist.
- Eine Änderung während einer laufenden Frage verwirft diese ohne Wertung und stellt sofort eine neue, wie beim Wechsel der Kartentypen. Eine nach einem Fehler vorgemerkte Karte kommt nur wieder, wenn sie noch zum Filter passt.

**Ablauf**

- Auswahl nach denselben Gewichten wie Karten: Schwächere kommen öfter.
- Stapel wie bei Schwachstellen: „Sitzt noch nicht“ und „Sitzt“.
- Nach einer Antwort: höchstens acht schwächste Karten der Auswahl und die Heatmap. Diese zeigt hier auch gesperrte Karten in ihrer echten Farbe.
- Eine gesenkte Zielzeit sperrt wie auf jeder Kartenseite Positionen für Karten. Im freien Modus werden sie weiter gefragt.

**Einbau**

- Name „Freies Üben“ / „Free practice“, Route `#/notes/auswahl`, eigener Übungszeit-Bereich `notes.auswahl`. Nicht `frei`: Die Farbe `--tool-frei` gehört schon dem Vibrato Coach und gleicht der von Drill.
- Die Kachel steht vor Fortschritt und bekommt Taste 5, Fortschritt rückt auf 6. Sie zeigt, wie viele Karten gewählt sind.
- Sechs Kacheln stehen als drei Spalten in zwei Reihen. Karten verliert dafür die doppelte Breite, bleibt aber als erster Modus hervorgehoben.

## Geprüft wird

- Filterlogik: Töne, Saiten, Zone und Alle Stellen, leere Auswahl, ungültige gespeicherte Werte.
- Seite: Gesperrte Karten werden gefragt und gespeichert, `unlocked` ändert sich nie, auch nicht bei einer Gitarren-Korrektur. Filterwechsel mitten in der Frage, letzter Ton und letzte Saite.
- Check: Frei beantwortete, gesperrte Karten tauchen dort nicht auf.
- Startseite: sechs Kacheln und Tasten 1–6. Aussehen im Browser, hell und dunkel, auch schmal.

## Was dem Bauenden bleibt

Abstände, die Bereichsfarbe, das Symbol der Kachel, die englischen Texte und die Zeile in README und AGENTS.md.
