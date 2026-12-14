# Inlay Notes: Täglicher Check mit FSRS – Design

Status: am 2026-12-13 vom Nutzer freigegeben. Löst den Punkt „FSRS-‚Täglicher Check‘“ aus `docs/notes/design/2026-11-30-notelearner-design.md` §8 ein.

Mit **(C)** markierte Punkte sind Claudes Vorschläge und können korrigiert werden.

## 1. Wozu

„Karten“ trainiert Geschwindigkeit und schaltet Neues frei. Ob eine sitzende Karte rechtzeitig wiederkommt, bevor sie verblasst, ist dort nicht garantiert: Die Tage seit der letzten Antwort sind nur ein Gewicht beim Ziehen (höchstens ×3 nach 14 Tagen).

Der tägliche Check fragt gezielt die Karten ab, die laut Vergessensmodell gerade zu verblassen drohen. Er soll auch dann reichen, wenn irgendwann nur noch mit ihm geübt wird.

## 2. Vom Nutzer entschieden (2026-12-13)

1. FSRS steuert den täglichen Check, keine festen Stufen. Version: **FSRS-7**.
2. Die gemessene Zeit bestimmt die Bewertung, keine Selbstbewertung.
3. Langsam abgezählt zählt als vergessen. Beispiel: sieben Sekunden bei drei Sekunden Zielzeit.
4. **Alle Antworten zählen**, auch mehrere am selben Tag.
5. Die Abstände kommen aus den offiziellen Standardwerten, mit einer **Obergrenze** für den Fall, dass nur noch der Check benutzt wird.

Weiter gültig aus dem ursprünglichen Design: keine „Für heute fertig“-Sperre (der Check endet, aber „Karten“ läuft immer weiter), und es muss nachvollziehbar sein, warum eine Karte kommt.

**Nicht-Ziele:** Änderungen an Auswahl und Freischaltung in „Karten“, Anpassung der FSRS-Werte an die eigenen Daten, ein geführter Ablauf über mehrere Modi, Erinnerungen oder Benachrichtigungen.

## 3. Ansätze

- **Gewählt: FSRS-7, selbst geschrieben** als kleine Datei mit den offiziellen Standardwerten. **(C)** Geprüft wird gegen Referenzwerte aus `ts-fsrs` 6.0.1.
- **Verworfen: `ts-fsrs` als Abhängigkeit.** Es bringt Planer, Lernschritte und Datentypen mit, die hier niemand braucht. **(C)**
- **Verworfen: FSRS-6.** Einfacher, führt aber nur eine Gedächtnisstärke pro Karte. FSRS-7 trennt Kurz- und Langzeitgedächtnis und rechnet mit Bruchteilen von Tagen, deshalb kann es jede Antwort werten.
- **Verworfen: feste Stufen.** Die Abstände wären geraten.

## 4. Bewertung und Gedächtnis

**Aus Zeit wird Note**, immer gegen die Zielzeit der Karte (Zonen und „Alle Stellen“ haben ihre eigene, Gitarrenzeiten werden umgerechnet wie überall):

| Antwort | Note |
|---|---|
| falsch, oder mindestens doppelte Zielzeit | Again |
| richtig, über der Zielzeit | Hard |
| richtig, innerhalb der Zielzeit | Good |

FSRS kennt keine Antwortzeiten, diese Übersetzung ist deshalb eine eigene Festlegung. Easy wird nicht vergeben. **(C)**

**Jede Antwort zählt**, auch aus „Karten“ und „Schwachstellen“, mit der echten Zeit seit der vorigen. Für sitzende Karten verkleinert Üben dort den Check. Neue und verfehlte Karten werden dagegen schon nach Minuten bis Stunden wieder fällig, die Zahl kann nach einer Sitzung in „Karten“ also auch steigen. Eine richtige Antwort direkt nach der letzten verlängert den Abstand kaum, weil das Modell dann ohnehin erwartet, dass man es noch weiß.

**Nichts Neues wird gespeichert.** Der Gedächtnisstand wird aus den vorhandenen Antworten berechnet. Daraus folgt:
- Der bisherige Verlauf zählt ab dem ersten Tag.
- Korrigierte Gitarrenantworten wirken sofort.
- Eine geänderte Zielzeit bewertet auch alte Antworten neu. Wer sie senkt, bekommt also mehr fällige Karten. Die Sicherheit rechnet heute schon so.

**Fällig** ist eine Karte, sobald einer der beiden Fälle eintritt:
1. Ihre Abrufwahrscheinlichkeit fällt unter 90 % (Standard von `ts-fsrs` und Anki). Nach einem Fehler kann das schon nach Stunden sein, also noch am selben Tag.
2. Die letzte Antwort ist **30 Tage** her (Obergrenze, vom Nutzer bestätigt: erst einmal 30, dann schauen, wie es läuft).

**Zur Obergrenze:** Einen brauchbaren offiziellen Wert gibt es nicht, der Standard sind 36.500 Tage, also praktisch keine Grenze. 30 Tage bedeuten bei allen 156 Karten mindestens gut 5 Karten am Tag, 60 Tage knapp 3. Ein Schalter ist nicht nötig: Wer auch in „Karten“ übt, beantwortet die Positionen dort, und die Grenze greift gar nicht erst.

## 5. Die Seite

Eine weitere Variante der vorhandenen Sitzungsseite (`sessionPage`), Route `#/notes/check`. Eingabe, Kartentypen, Zielzeiten, Rückmeldung und Ton sind dieselben wie in „Karten“.

```
Täglicher Check

Noch 5 von 8   1 kommt noch einmal
[■ ■ ■ ▣ □ □ □ □]          grün = gewusst, rot = kommt noch einmal, grau = offen

                        A · Saite 5

[Griffbrett]

✓ 1,9 s · Sicherheit 1,32 · Erinnerung war 84 % · wieder in 14 Tagen
```

**Geändert am 2026-12-14 (vom Nutzer entschieden): Der Check hat ein Ende.** Er ist eine Liste zum Abarbeiten. Zum endlosen Üben gibt es Karten, Drill und Schwachstellen.

- **Welche Karten:** freigeschaltete Karten der gewählten Typen, die schon mindestens einmal beantwortet wurden und beim Start fällig sind. Die Liste steht mit dem Start fest. Was währenddessen fällig wird, wartet auf den nächsten Check.
- **Vor dem Start** steht groß „8 Karten fällig“ oder „Nichts fällig“ mit „Nächste Karte in 5 Stunden“.
- **Verfehlte Karten** (falsch oder zu langsam) kommen im selben Check wieder, bis sie sitzen. Dazwischen liegen andere offene Karten. Nur wenn sonst nichts mehr offen ist, kommt eine Karte direkt noch einmal.
- **Nicht gewertet:** Nach über 60 s bleibt die Karte offen, und die Ergebniszeile sagt es.
- **Am Ende** steht „Geschafft“, wie viele Karten mehr als einen Anlauf brauchten, wann die nächste fällig ist und ein Knopf zu „Karten“.
- **„Geschafft“ gilt für den Moment, nicht für den Tag** (vom Nutzer bestätigt): Verfehlte Karten dürfen nach FSRS schon nach Minuten wieder fällig sein.
- **Esc** bricht ab. Was offen ist, bleibt fällig.
- **Andere Kartentypen oder andere Eingabe** beginnen eine neue Liste.
- **Warum eine Karte kommt:** Ist sie nur wegen der 30 Tage dran, obwohl die Erinnerung noch über 90 % liegt, steht das dabei („nach 30 Tagen aufgefrischt“).
- **Auswertung unter der Antwort:** die schon beantworteten Karten dieses Checks und wann sie wiederkommen. Offene Karten stehen nicht dort, weil die Liste die Notennamen nennt und damit die Antwort verriete.
- **Freischalten:** Der Check schaltet nichts frei, wie „Schwachstellen“. Die Antworten zählen in derselben Statistik.
- **Noch nichts beantwortet:** Ein Satz verweist auf „Karten“.

**Startseite von Notes:** eine Kachel „Täglicher Check“. Ist etwas fällig, steht dort hervorgehoben „8 fällig“, sonst „Nichts fällig · nächste in 5 Stunden“. Die Angabe erneuert sich jede Minute und beim Zurückkehren zum Tab. Sie steht an vierter Stelle (Taste 4), „Fortschritt“ rückt auf Taste 5. So behalten Karten, Drill und Schwachstellen ihre Tasten. **(C)**

**Popup auf der Heatmap:** zusätzlich Abrufwahrscheinlichkeit und „wieder in … Stunden“ oder „… Tagen“.

**Übungszeit:** eigener Bereich `notes.check` mit eigener Farbe.

## 6. Bauweise

- `src/tools/notes/core/memory.ts` (neu, ohne DOM): Note aus einer Antwort, Gedächtnisstand aus dem Verlauf, Abrufwahrscheinlichkeit, Zeit bis fällig (schrittweise gesucht, höchstens bis zur Obergrenze). Gerechnet wird mit der echten Zeit zwischen zwei Antworten, nie unter null, falls die Uhr verstellt wurde.
- `ui/session.ts`: dritter Modus `check` für Kartenauswahl, Ergebniszeile und Auswertung.
- Anzuschließen: `tool.ts`, `core/tools.ts`, `ui/home.ts`, `ui/heat.ts`, `ui/i18n.ts` (de und en), `styles.css`, das Kachelraster in `src/shared/styles.css` (bisher auf vier Kacheln ausgelegt), README und AGENTS.md.
- Das Speicherformat und `DB_VERSION` bleiben unverändert.
- Formeln und Gewichte stammen aus `ts-fsrs` (MIT). Der Lizenzhinweis kommt wie bei pitchy in alle HTML-Seiten.
- Nebenbei behoben: Nach einer Gitarrenantwort über 60 s (nicht gespeichert) konnte ein Korrekturklick eine frühere Gitarrenantwort überschreiben. Hier würde das auch das Gedächtnis der Karte verfälschen.

**Tests:**
- FSRS-Werte gegen feste Referenzreihen aus `ts-fsrs` 6.0.1, mit Abständen von Sekunden bis Monaten.
- Grenzen der Noten: genau Zielzeit, genau doppelte Zielzeit, Gitarre, Zonen.
- Mehrere Antworten am Tag, Obergrenze, zurückgestellte Uhr.
- Seite: Fällige zuerst, danach läuft es weiter, nichts wird freigeschaltet, leerer Zustand.
- Kachel und Tasten auf der Startseite.

Danach Sichtprüfung im Browser in beiden Designs und mehreren Breiten.

## 7. Grenzen

- FSRS wurde für „gewusst oder vergessen“ angepasst, nicht für „schnell genug“. Die Prozentwerte sind deshalb anfangs nur ungefähr richtig.
- FSRS behandelt jede Karte einzeln. Dass benachbarte Positionen einander helfen, kennt es nicht.
- FSRS-7 ist jung, seine Standardwerte können sich noch ändern. Weil kein Gedächtnisstand gespeichert wird, lassen sie sich ohne Datenumzug austauschen.
- Grob simuliert (156 Karten, nur der Check, einmal am Tag): 13–23 Karten am Tag in den ersten zwei Monaten, später 6–7.
- Ein Fehler bei einer sitzenden Karte wirkt lange nach: Sie kommt nach gut einem Tag wieder und braucht etwa fünf Wiederholungen über rund 60 Tage bis zurück zur Obergrenze. Falsch gehörte Gitarrenantworten sollte man deshalb gleich per Klick korrigieren.
- Nach einigen Monaten lässt sich aus dem gespeicherten Verlauf prüfen, ob Karten mit vorhergesagten 90 % auch in etwa 90 % der Fälle saßen, und bei Bedarf nachjustieren.
