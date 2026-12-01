# Rahmen-Ausbau: Allgemein, Übungszeit-Übersicht, Gitarre im Rahmen – Design

Stand: 2026-12-01. Vor Phase 3. Grundlage: [Phase-1-Design](2026-12-01-phase-1-shell-design.md), [Entscheidungen](../../design/2026-12-01-inlay-sessions-entscheidungen.md). Entwürfe (nicht in Git): `.superpowers/brainstorm/mockups/startseite-v2.html`.

> **Änderung 2026-12-01 (Nutzerwunsch während der Umsetzung):** „Dein Jahr“ wird eine **3-Monats-Ansicht** (13 Wochen, Mo–So) mit Blättern ‹ ›: zurück bis zum ältesten Eintrag, vor bis heute. Titel „Letzte 3 Monate“, beim Blättern der Zeitraum. Die Abschnitte zum Jahr unten gelten sonst unverändert (Stufen, Tooltips, Monatsnamen, Zusammenfassung pro angezeigtem Zeitraum).

## Absicht

Inlay Notes soll nur noch zeigen, was Noten betrifft. Alles, was alle Werkzeuge angeht, gehört in den Rahmen (die Shell):

- Daten,
- Gitarre (Audio-Eingang),
- die Übungszeit mit ihrem Log.

Die Startseite wird zur Übersicht: Werkzeuge oben, darunter, wie viel und an welchen Tagen geübt wurde. Innerhalb eines Werkzeugs gibt es die Detailansicht seiner eigenen Übungszeit (bei Notes: Karten, Drill, Weak Spots).

Warum jetzt: Vor Vibrato und Bend Coach soll der Rahmen sauber sein. Sonst bekäme jedes neue Werkzeug wieder eigene Daten-, Gitarren- und Zeit-Seiten.

## Ziele

1. **Startseite** (Entwurf 2): Werkzeug-Kacheln und Kachel „Allgemein“ oben, darunter Kennzahlen, darunter nebeneinander „Diese Woche“ (7 Tage, Balken nach Werkzeug) und „Dein Jahr“ (Kalender wie bei GitHub).
2. **Seite „Allgemein“** mit vier Reitern: Übungszeit, Log, Gitarre, Daten.
3. **Gitarre im Rahmen:** NoteLearners Gitarren-Seite zieht in die Shell (Variante a, vom Nutzer gewählt). Die Geräte-Einstellung wird gemeinsam. Der Audio-Code wird ein gemeinsamer Baustein.
4. **Notes-Fortschritt** nur noch mit Notes-Inhalten: Reiter „Noten“ (wie heute) und „Übungszeit“ (nur Notes, nach Bereich). Die Reiter Daten und Gitarre entfallen dort.

## Nicht-Ziele

- Keine Vereinigung mit Vibratos Kalibrierung (DI/Mikrofon, Latenz, Übersprechen, A4). Die kommt mit Phase 3, wenn Vibrato da ist.
- Keine Platzhalter-Kacheln für noch nicht vorhandene Werkzeuge (siehe Entscheidungen von Claude).
- Keine neue Messtechnik, kein neues Stimmgerät. Die Gitarren-Seite verhält sich wie heute.
- Kein Redesign der Notes-Seiten außerhalb des Fortschritts.

## Anti-Ziele

- Die Übungszeit, die Gerätewahl oder irgendein Fortschritt geht beim Umbau verloren.
- Die Shell importiert Notes-Code (die Grenze bleibt, `boundary.test.ts`).
- Die Kennzahlen widersprechen einander, etwa wenn „7 Tage“ auf der Startseite und in „Allgemein“ verschiedene Werte zeigt.
- Die Startseite wird bei großem Log spürbar langsam.

## Randbedingungen

- Wie Phase 1: TypeScript, Vite, Vitest, kein Framework, keine neuen Abhängigkeiten, alles per `file://`.
- Design-Regeln aus `AGENTS.md`: Tokens, Graphit mit einem Akzent, Farbe für Daten, keine Gradients oder Großbuchstaben-Labels.
- Alle Texte de + en über i18n.
- Das Datenformat bleibt `Whole` Version 1, Änderungen werden Feld für Feld normalisiert.

## Ansätze

Es gibt einen naheliegenden Weg. Die Shell hat Seiten, Routen und den gemeinsamen Datensatz schon. „Allgemein“ wird eine Gruppe von Shell-Seiten mit gemeinsamer Reiterleiste. Die Gitarren-Seite und der Audio-Code ziehen nach `src/shell` bzw. `src/shared`.

Verworfene Alternativen:

| Alternative | Warum nicht |
|---|---|
| „Allgemein“ als eigenes Werkzeug in der Registry | Es hat keinen eigenen Datenbereich, und die Shell-Seiten gibt es schon. Ein Pseudo-Werkzeug würde den Vertrag verbiegen. |
| Gitarre bei Notes lassen und nur in „Allgemein“ verlinken | Widerspricht dem Ziel: Gitarre ist Teil des Rahmens und wird von Vibrato und Bend Coach mitbenutzt. |
| Phase 4 vorziehen (Gitarren-Seite gleich mit Vibratos Kalibrierung vereinigen) | Vom Nutzer verworfen (Variante a). Mit Vibrato zusammen einfacher. |

## Design

### Routen

| Route | Inhalt |
|---|---|
| `#/` | Startseite |
| `#/zeit` | Allgemein › Übungszeit |
| `#/log` | Allgemein › Log |
| `#/gitarre` | Allgemein › Gitarre |
| `#/daten` | Allgemein › Daten |
| `#/notes/fortschritt` | Notes › Fortschritt › Noten |
| `#/notes/fortschritt/zeit` | Notes › Fortschritt › Übungszeit (nur Notes) |

- `#/zeit` und `#/daten` behalten ihre Adressen, damit vorhandene Links und Lesezeichen weiter funktionieren.
- `#/notes/fortschritt/gitarre` entfällt. Wer die alte Adresse aufruft, landet über die Regel für unbekannte Routen auf der Startseite.
- „Allgemein“ hat keine eigene Route: Die Kachel führt auf `#/zeit`, die Reiterleiste verbindet die vier Seiten.

### Startseite

```
Inlay Sessions                              Sprache ▾  Notennamen ▾  Design ▾
guitar practice that measures, not judges.

[Inlay Notes →        ] [ (weitere Werkzeuge) ] [Allgemein →                ]
 Töne auf dem Griffbrett                         Übungszeit & Log  3 h Woche
 42 von 150 Karten frei                          Gitarre    Helix LT · Kanal 1
                                                 Daten      Backup vor 3 Tagen

[ Heute 24 min | 7 Tage 3 h 10 min | 30 Tage 13 h 5 min | Serie 6 Tage ]

[ Diese Woche   3 h 10 min ]   [ Dein Jahr  142 Tage · längste Serie 18 ]
  Balken Mo–So, gestapelt       53 Wochen × 7 Tage, 5 Stufen
  ● Notes ● Vibrato ● Sonstiges  weniger ▫▫▫▫▪ mehr
```

- **Werkzeug-Kacheln:** wie heute aus der Registry.
- **Kachel „Allgemein“:** immer die letzte. Drei Zeilen mit je einem Link:
  - „Übungszeit & Log“ führt auf `#/zeit` und zeigt die Wochensumme.
  - „Gitarre“ führt auf `#/gitarre` und zeigt Gerät und Kanal, oder „nicht eingerichtet“.
  - „Daten“ führt auf `#/daten` und zeigt das Alter des letzten Backups, oder „noch kein Backup“.
  - Tastenkürzel: Die Werkzeuge haben 1…n, „Allgemein“ hat n+1.
- **Kennzahlen:**
  - Heute, 7 Tage und 30 Tage als Summe der Übungszeit über alle Werkzeuge. Gerechnet wird genauso wie auf `#/zeit`, damit die Werte überall gleich sind; dieselbe Funktion wird geteilt.
  - **Serie** = Anzahl Tage am Stück bis heute mit mindestens 1 Minute Übung. Ist heute noch keine Minute erreicht, zählt die Serie bis gestern (vom Nutzer bestätigt).
- **Diese Woche:**
  - Die letzten 7 Tage bis heute als gestapelte Balken, eine Farbe pro Werkzeug (nicht pro Bereich), Tagesnamen darunter.
  - Legende mit Summe pro Werkzeug. „Sonstiges“ ist Zeit mit dem Schlüssel `shell` (z. B. Stoppuhr auf der Startseite; vom Nutzer bestätigt).
  - Werkzeugfarbe: eine Farbe pro Werkzeug in Registrierungsreihenfolge aus einer festen Palette in `styles.css` (siehe unten), `shell` in `--tool-other`.
- **Dein Jahr:**
  - Die letzten 53 Wochen bis einschließlich der laufenden, Spalten = Wochen, Zeilen = Wochentage Mo–So.
  - Tage in der Zukunft bleiben leer. Monatsnamen über den Spalten, in denen ein Monat beginnt.
  - Farbstufen nach Minuten pro Tag: 0, unter 15, unter 30, unter 60, ab 60. Stufe 0 neutral, die anderen im Akzent in steigender Deckkraft.
  - Jede Zelle hat einen Tooltip mit Datum und Dauer, das Raster ein `aria-label` mit der Zusammenfassung („142 Tage geübt, längste Serie 18 Tage“).
  - Kopfzeile: Anzahl geübter Tage im Zeitraum und die längste Serie im Zeitraum.
- Die heutige Zeile „Diese Woche … · Übungszeit → · Daten →“ entfällt, die Kachel „Allgemein“ ersetzt sie.
- Backup-Hinweis und Speicherwarnung bleiben wie heute.
- **Schmale Bildschirme:** Kacheln umbrechend, Woche und Jahr untereinander, das Jahr scrollt waagerecht, die neueste Woche bleibt sichtbar (Startposition rechts).

### Seite „Allgemein“

- Gemeinsamer Kopf auf allen vier Seiten: „← Start“, Titel „Allgemein“, Reiter Übungszeit · Log · Gitarre · Daten. Der aktive Reiter ist mit `aria-current="page"` markiert.
- **Übungszeit (`#/zeit`):**
  - Kennzahlen Heute, 7 Tage, 30 Tage, Gesamt.
  - Letzte 30 Tage als Balken nach Werkzeug.
  - „Nach Werkzeug, gesamt“.
  - Die Liste aller Einträge zieht nach „Log“ um.
- **Log (`#/log`):** die heutige Eintragsliste mit Bearbeiten und Löschen, nach Tag gruppiert, „Ältere anzeigen“. Verhalten unverändert, nur auf eigener Seite.
- **Gitarre (`#/gitarre`):** NoteLearners Gitarren-Seite, unverändert im Verhalten: Gerät, Kanal, Pegel pro Kanal, Noise-Gate, Stimmgerät, Griffbrett mit den Stellen des erkannten Tons, Messwerte, Bericht kopieren.
- **Daten (`#/daten`):** wie heute.

### Gitarre im Rahmen

- **Gemeinsame Einstellung:** `shared.settings.input = { deviceId, deviceLabel, channel, gateDb }`, normalisiert wie heute in Notes (Kanal 1–32, Gate −80 bis −10 dB, Standard −50).
  - Notes liest sie künftig aus `app.shared.settings.input`, in `guitar-input.ts` und überall, wo heute `app.state.settings.input` steht.
  - Notes' eigener Teil verliert das Feld.
- **Gemeinsamer Audio-Code** zieht nach `src/shared/`:
  - `audio/input.ts`, `open-saved.ts`, `pitch.ts`, `note-tracker.ts`, `test-signals.ts`,
  - `core/instrument.ts` (das Modell der offenen Saiten; die Gitarren-Seite und später Vibrato brauchen es),
  - `ui/gate-meter.ts`, `ui/fretboard.ts`.
  - Alles mit seinen Tests. Notes importiert diese Module dann aus `src/shared/`.
- **Texte:** Die Texte der Gitarren-Seite und der Pegel-/Gate-Anzeige ziehen in die Shell-Texte. Was Notes weiterhin selbst braucht (Gate-Beschriftung in den Sitzungen), bleibt in Notes' Texten oder kommt aus `shared`, nach Wahl des Umsetzers, ohne doppelte Pflege.
- **Instrument:**
  - Heute wählt Notes' Einstellung `instrumentId` die Saiten der Gitarren-Seite. Es gibt nur ein Instrument (`GUITAR_6_STD`).
  - Die Gitarren-Seite im Rahmen nimmt fest dieses Instrument. Eine Instrumentwahl im Rahmen kommt, wenn es ein zweites gibt.
- **Daten-Übernahme:**
  - Wer das Toolkit seit Phase 1 nutzt, hat die Gerätewahl in `notes.settings.input`. Beim Laden wird sie einmal nach `shared.settings.input` gehoben, wenn dort noch nichts steht.
  - Der Weg dafür: ein optionaler Haken im Tool-Vertrag, `liftShared?(rawToolState): Partial<SharedSettings>`. Ihn ruft die Shell beim Normalisieren auf, bevor der Notes-Teil normalisiert wird.
  - Das muss auf **beiden** Ladewegen geschehen: in `normalizeWhole` (localStorage, Import) und in `ShellDb.load` (IndexedDB; dort kommen Notes' Einstellungen aus dem Schlüssel `notes.settings`). Der nächste Speichervorgang schreibt dann den gemeinsamen Teil mit `input` und Notes' Teil ohne.
  - NoteLearners Übernahme (`splitAppState`) legt `input` ebenfalls in den gemeinsamen Teil.

### Notes-Fortschritt

- Reiter: **Noten** (`#/notes/fortschritt`, wie heute) und **Übungszeit** (`#/notes/fortschritt/zeit`).
- **Übungszeit in Notes:**
  - Kennzahlen Heute, 7 Tage, 30 Tage, Gesamt, nur für `notes.*`.
  - Letzte 30 Tage als Balken nach Bereich (Karten, Drill, Weak Spots, Sonstiges) in den heutigen Bereichsfarben.
  - Aufteilung nach Bereich gesamt.
  - Verlinkt auf das Log in „Allgemein“. Bearbeitet wird nur dort, es gibt keine zweite Bearbeitungsliste.
- Die Bausteine dafür (Kennzahlen, Balken, Aufteilung) sind dieselben wie in „Allgemein“, gefiltert auf ein Werkzeug. Sie liegen in der Shell und werden Werkzeugen angeboten. Nötig ist dafür eine kleine Ergänzung des Vertrags: Seiten bekommen über ihren Kontext eine Funktion, die die Übungszeit-Ansicht für ihr Werkzeug rendert, `app.practiceView(el)`. So importiert Notes keinen Shell-Code, und die Shell keinen Notes-Code.
- Der Übungszeit-Abschnitt auf der Notes-Startseite (7 Tage nach Bereich) bleibt, mit der Überschrift als Link auf den neuen Reiter.

### Werkzeugfarben

- `styles.css` bekommt eine kleine Palette `--tool-1 … --tool-6` (hell und dunkel jeweils ausdrücklich definiert). Werkzeug n in Registrierungsreihenfolge nimmt `--tool-n`.
- Die Bereichsfarben innerhalb von Notes (`--tool-karten` usw.) bleiben unverändert.
- `--tool-1` ist das Akzentblau, damit Notes auf der Startseite so aussieht wie heute.

### Tests und Abnahme

- **Kennzahlen:**
  - gleiche Werte auf Startseite und `#/zeit` bei gleichem Log;
  - Serie mit und ohne Übung heute;
  - Serie mit einer Lücke von einem Tag;
  - Zeit über Mitternacht zählt für beide Tage anteilig (wie `totalsByTool` heute).
- **Jahr:**
  - 53 × 7 Zellen, Zukunft leer;
  - Stufen an den Grenzen 0 / 14:59 / 15:00 / 59:59 / 60:00 Minuten;
  - Monatsnamen in der richtigen Spalte;
  - Sommerzeit-Wechsel verschiebt keine Tage (wie `lastDays` heute).
- **Woche:** eine Farbe pro Werkzeug, Legende mit Summen, „Sonstiges“ nur bei `shell`-Zeit.
- **Kachel „Allgemein“:**
  - Gitarren-Zeile mit und ohne eingerichtetes Gerät;
  - Backup-Zeile;
  - Tastenkürzel n+1.
- **Allgemein:**
  - Reiter auf allen vier Seiten, aktiver Reiter markiert;
  - Log mit den heutigen Bearbeiten/Löschen-Tests (umgezogen);
  - Gitarren-Seite mit den heutigen Tests (umgezogen, gegen `shared.settings.input`).
- **Notes:**
  - Fortschritt hat genau die Reiter Noten und Übungszeit;
  - Notes-Übungszeit zeigt nur `notes.*`;
  - Karten und Drill mit Gitarre lesen das Gerät aus `shared`.
- **Übernahme:**
  - `notes.settings.input` aus Phase-1-Daten landet in `shared.settings.input`, ein vorhandener Wert dort wird nicht überschrieben;
  - NoteLearners `input` kommt beim Import mit.
- **Grenze:** `boundary.test.ts` bleibt grün (Shell und `shared/` importieren keine Werkzeuge).
- **Browser:** Startseite, Allgemein (alle Reiter) und Notes-Fortschritt in beiden Themes, per `file://`; Gitarren-Seite öffnet ein Gerät (Fake-Mikrofon) und zeigt Pegel und Stimmgerät.

### Dem Umsetzer überlassen

- Genaue Signaturen (`practiceView`, `liftShared`), Dateiaufteilung in `src/shell` und `src/shared`.
- Ob die Gate-Beschriftungs-Texte in `shared` oder doppelt in Shell und Notes liegen (Hauptsache keine doppelte Pflege).
- Genaue Zahlen der Abstände und Kästchengrößen im Jahr (Entwurf: 8 px, 2 px Abstand).

## Entscheidungen von Claude (zur Prüfung)

1. **Keine Platzhalter-Kacheln** für Vibrato und Bend Coach („kommt mit Phase 3“), obwohl der Entwurf sie zeigte. Kacheln kommen aus der Registry, tote Kacheln wären Oberfläche ohne Funktion.
2. **Routen:** `#/zeit` und `#/daten` bleiben, neu sind `#/log` und `#/gitarre`. Es gibt keine eigene Adresse für „Allgemein“.
3. **Serie:** ab 1 Minute pro Tag. Die Stufen im Jahr liegen bei 15/30/60 Minuten.
4. **Gerätewahl aus Phase 1** wird über einen kleinen Haken im Tool-Vertrag (`liftShared`) in den gemeinsamen Teil gehoben, statt sie zu verwerfen.
5. **Die Gitarren-Seite im Rahmen nutzt fest die 6-saitige Standardgitarre**, solange es nur dieses Instrument gibt.
6. **Notes bearbeitet keine Log-Einträge selbst.** Seine Übungszeit-Ansicht verlinkt auf das Log in „Allgemein“.
7. **Werkzeugfarben** kommen aus einer festen Palette nach Registrierungsreihenfolge. Notes bleibt Akzentblau.
