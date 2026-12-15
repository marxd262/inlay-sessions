# Werkzeugleiste – Design

Status: am 2026-12-14 vom Nutzer freigegeben, Schritt 1 umgesetzt. Vorlage ist der Prototyp `.superpowers/prototypes/werkzeugleiste/`, Variante A (nicht im Repo).

Mit **(C)** markierte Punkte sind Claudes Vorschläge und können korrigiert werden.

## 1. Wozu

Die schwebende Leiste unten kann bisher nur Zeit messen. Sie soll Platz für Werkzeuge bieten, die man auf mehreren Seiten braucht, und dabei so schlicht bleiben wie heute.

Außerdem ist sie heute 660 px breit. Auf dem Handy ist sie links und rechts abgeschnitten, der Knopf zum Einklappen ist nicht erreichbar.

**Vom Nutzer entschieden (2026-12-14):**
- Ein Platz pro Werkzeug. In Ruhe nur das Symbol, sonst daneben der Wert.
- Die Bedienung öffnet sich in einem Feld **über** der Leiste.
- Zuerst das Grundgerüst mit den vorhandenen Zeitfunktionen, neue Werkzeuge danach.

**Anti-Ziele:**
- Eine Leiste, die unruhig wird oder sich beim Öffnen verschiebt.
- Ein Gerüst auf Vorrat: Es kann nur, was die Zeitfunktionen brauchen.

## 2. Die drei Schritte

| Schritt | Inhalt | Kommt dafür neu dazu |
|---|---|---|
| **1. Grundgerüst** (dieses Dokument) | Übungszeit, Stoppuhr, Timer | Plätze, Feld, Handy-Ansicht |
| 2. Stimmgerät | Note, Abweichung, sechs Saiten | Das Feld meldet, wenn es zugeht (Mikrofon aus). Seiten können sich pausieren lassen. |
| 3. ~~Metronom~~ Aufnahme | Aufnehmen, anhören | Das Metronom wurde am 2026-12-15 verworfen: Übungen, die einen Klick brauchen, haben ihren eigenen. Stattdessen die Aufnahme, siehe `2026-12-15-aufnahme-design.md`. |

Schritt 2 und 3 bekommen eigene Designs (Schritt 2: `2026-12-14-stimmgeraet-design.md`). Schritt 1 verbaut ihnen nichts: Ein weiterer Platz ist ein weiterer Eintrag in einer Liste, und die Leiste kennt keine einzelnen Werkzeuge.

## 3. Ansätze

- **Gewählt: Leiste und Zeitfunktionen trennen.** Eine neue Datei zeichnet Plätze, Feld und Einklappen. `tracker.ts` behält die Zeitlogik und liefert drei Plätze. Für den Rest der App ändert sich nichts.
- **Verworfen: `tracker.ts` erweitern.** Mit Stimmgerät und Metronom würde aus der Zeitmessung eine Sammeldatei.
- **Verworfen: Werkzeuge können sich schon jetzt eintragen.** Das braucht erst das Metronom.

## 4. Die Leiste

```
Ruhe:     ● Heute 12 min  │  ⏱   ⌛  │ ⌄
Läuft:    ● 04:12  │  ⏱ 03:20 ▶   ⌛ 08:31 ⏸  │ ⌄
Klein:    ⌛ 08:31 ⌃
```

**Plätze**
- **Übungszeit:** Punkt und „Heute 12 min“. Solange automatisch gezählt wird, ist der Punkt grün, und statt „Heute“ steht die laufende Phase.
- **Stoppuhr und Timer:** in Ruhe nur das Symbol. Sobald Zeit aufgelaufen ist, stehen Wert und ein Knopf daneben: anhalten oder weiterlaufen.
- **Eine angehaltene Uhr bleibt sichtbar**, bis sie zurückgesetzt wird. Ein abgelaufener Timer zeigt 00:00, damit man ihn auch ohne Ton bemerkt. Sein Knopf startet dieselbe Zeit noch einmal. (Im Prototyp verschwand beides.)
- **Was gerade läuft**, hat ein Symbol in der Akzentfarbe.

**Feld**
- Ein Klick auf einen Platz öffnet sein Feld, ein zweiter schließt es. Es ist immer höchstens eines offen.
- Es schließt sich auch mit Esc, bei einem Klick daneben und beim Wechsel der Seite. **(C)**
- Esc ist dann verbraucht und beendet nicht zusätzlich eine laufende Übung, wie beim Einstellungsmenü.
- Das Feld steht mittig über der Leiste. Die Leiste bewegt sich dabei nicht.

| Feld | Inhalt |
|---|---|
| Übungszeit **(C)** | heute insgesamt, laufende Phase, Schalter „Automatisch erfassen“, Link zur Seite Übungszeit |
| Stoppuhr | Zeit groß, Start/Pause, Zurücksetzen |
| Timer | Zeit groß, 5 · 10 · 15 · 20 min, Start/Pause, Zurücksetzen |

Heute schaltet ein Klick auf „Auto“ die Erfassung sofort aus, auch aus Versehen. Als Schalter im Feld passiert das nicht mehr.

**Tastatur**
- Leertaste und Enter auf einem Knopf der Leiste bedienen nur diesen Knopf, nicht zugleich die Übung auf der Seite.
- Nach einem Mausklick gibt der Knopf den Fokus ab. Die Leertaste gehört dann wieder der Übung.

**Eingeklappt**
- Übrig bleibt, was läuft, sonst „12 min heute“. Ein Klick klappt die Leiste wieder aus.
- Mit der Maus darüber klappt sie kurz ganz auf und geht beim Verlassen wieder zu (vom Nutzer nach dem Ausprobieren zurückgewünscht). Ist ein Feld offen, bleibt sie so lange auf.
- **Eine Pinnnadel statt eines Pfeils** (vom Nutzer gewünscht): Sie steckt, solange die Leiste offen bleibt, und schwebt schräg darüber, wenn sie nur vorübergehend offen ist. Ein waagerechter Strich ist die Fläche, in der sie steckt; er bewegt sich nicht. Mit der Maus darüber zieht sie sich kurz heraus oder steckt sich hinein, je nachdem, was ein Klick bewirkt.
- Klick und Tastatur klappen sie dauerhaft aus. Bisher war die eingeklappte Leiste mit der Tastatur nicht zu öffnen.

**Schmale Bildschirme (bis 480 px)**
- Das Wort „Heute“ entfällt. Zeigt ein anderer Platz einen Wert, entfällt auch die Zahl daneben, der Punkt bleibt.
- Zeigen zwei Plätze einen Wert, liegt Anhalten im Feld statt in der Leiste.
- Leiste und Feld haben immer mindestens 8 px Abstand zum Rand.

## 5. Was gleich bleibt

- Wie Zeit gezählt, aufgeteilt und gespeichert wird, samt Ton und einmaligem Aufblinken beim Ablauf des Timers.
- Eine andere Minutenzahl hält den Timer an und stellt ihn neu.
- Die gespeicherten Einstellungen `tracker.auto` und `tracker.collapsed`.

## 6. Grenzen

- Stoppuhr und Timer starten mit zwei Klicks statt mit einem. Anhalten und Weiterlaufen bleiben bei einem, außer auf dem Handy mit zwei Werten.
- Die Leiste verdeckt weiterhin einen Streifen am unteren Rand der Seite.
- Wechselt man die Sprache, schließt sich ein offenes Feld.
