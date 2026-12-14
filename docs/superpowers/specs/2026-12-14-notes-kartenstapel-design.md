# Inlay Notes: Kartenstapel – Design

Status: am 2026-12-14 vom Nutzer freigegeben. Vorlage ist der Prototyp `.superpowers/prototypes/kartenstapel/` (nicht im Repo).

Mit **(C)** markierte Punkte sind Claudes Vorschläge und können korrigiert werden.

## 1. Wozu

Die Kartenmodi sollen sich mehr nach Karten anfühlen. Wohin eine Karte gelegt wird, soll zusätzlich etwas sagen: wann sie wiederkommt, ob sie sitzt, wie viele noch anstehen.

**Vom Nutzer entschieden (2026-12-14):**
- Karten kommen vom Stapel, drehen sich um und werden nach der Antwort weggelegt.
- Weggelegte Karten liegen verdeckt. Eine sichtbare Note würde von der gefragten ablenken.
- Name und Anzahl stehen über den Stapeln, damit Karte und Griffbrett nah beieinander sind.
- Das Tempo ist einstellbar.

**Anti-Ziele:**
- Die Animation bremst das Üben oder verfälscht die gemessene Zeit.
- Ein Stapel behauptet etwas, das die Auswahl nicht einhält.

**Nicht-Ziele:** Drill, Fortschritt und Startseite, Kartengeräusche, Änderungen an Auswahl, Freischaltung oder FSRS.

## 2. Ansätze

- **Gewählt: ein eigener Baustein für Tisch, Stapel und Bewegung.** Die Sitzungsseite sagt ihm nur, welche Karte wohin geht. Bewegt wird mit der Web Animations API des Browsers.
- **Verworfen: Einbau direkt in `session.ts`.** Die Datei hat schon rund 1000 Zeilen.
- **Verworfen: nur CSS-Übergänge.** Damit lässt sich eine laufende Bewegung nicht sauber beenden, wenn man früher antwortet.

## 3. Stapel je Modus

Links liegt, was noch zu tun ist, rechts, was erledigt ist.

| Modus | links | rechts |
|---|---|---|
| Täglicher Check | Offen · Noch einmal | Heute wieder · Diese Woche · Später |
| Karten | Gesperrt · Sitzt noch nicht | Sitzt |
| Schwachstellen | Sitzt noch nicht | Sitzt |

- **Täglicher Check:** „Heute wieder“, „Diese Woche“ und „Später“ richten sich nach der angezeigten, gerundeten Zeit: Stunden oder Minuten, 1 bis 6 Tage, ab 7 Tagen. Verfehlte Karten gehen auf „Noch einmal“. Die Stapel ersetzen den Balken, „Noch 4 von 8“ bleibt stehen.
- **Karten:** keine Angabe zur Wiederkehr, weil dort Schwäche und Zufall entscheiden, nicht ein Termin. Wird etwas freigeschaltet, wandert sichtbar eine Karte von „Gesperrt“ zu „Sitzt noch nicht“.
- **Schwachstellen:** die Stapel zeigen immer die jetzt schwächsten Karten. Eine Karte, die nicht mehr dazugehört, wird weggelegt und zählt dann nicht mehr mit. „Gesperrt“ fehlt, weil dort nichts freigeschaltet wird. **(C)**
- Die Karte in der Mitte zählt in keinem Stapel mit. Ein leerer Stapel ist ein gestrichelter Platz.

## 4. Die Karte

| Kartentyp | Frage | nach der Antwort |
|---|---|---|
| Bild → Name | ? | Note |
| Text → Name | Saite 5 · Bund 3, darunter ? | Note, die Stelle klein darüber |
| Name → Bild | Note, Saite 5 | Note, Saite 5 |
| Zone, Alle Stellen | Note, Bund 3–6 | Note, Bund 3–6 |

- Nach der Antwort bekommt die Karte einen grünen oder roten Rand und eine Zeile: im Check „in 14 Tagen“, „noch einmal“ oder „zu langsam“, sonst „sitzt“ oder „noch nicht“. Das Ergebnis steht also nie nur in der Farbe.
- **Grün heißt richtig, rot heißt falsch.** Einzige Ausnahme ist der Check: Richtig, aber zu langsam ist dort rot, weil die Karte noch einmal kommt. Wohin die Karte geht, sagt die Zeile. In „Karten“ kann eine richtige Antwort also grün sein und „noch nicht“ sagen, und eine falsche rot mit „sitzt“, wenn die Karte vorher sehr sicher war. **(C)**
- Eine Antwort über 60 Sekunden zählt nicht: kein farbiger Rand, „nicht gewertet“, die Karte geht zurück, woher sie kam.
- Ein offenes Vorzeichen („♭ _“) steht wie heute an der Stelle des Fragezeichens.
- **Rückseite:** Graphit mit zwei Perlmutt-Punkten wie am 12. Bund, in beiden Designs dunkel (vom Nutzer entschieden; Farbe bleibt beim Griffbrett).

## 5. Bewegung und Zeit

- **Einstellung „Kartentempo“** im Einstellungsfeld der Sitzung, gemeinsam für alle drei Modi: aus, zügig (170 ms), normal (260 ms), ruhig (420 ms). Startwert ist **ruhig**.
- Verlangt das Betriebssystem weniger Bewegung, gibt es keine, egal was eingestellt ist.
- **Die Zeit läuft ab dem Moment, in dem die Frage lesbar ist.**
  - Steht die Frage auf der Karte, ist das nach etwa einem Drittel der Bewegung, bei „ruhig“ also nach rund 150 ms. Ab dann nimmt auch die Gitarre Antworten an.
  - Bei „Bild → Name“ steht sie auf dem Griffbrett und ist sofort zu sehen. Dort läuft die Zeit sofort, sonst wären alle Antworten zu schnell gemessen und nicht mehr mit den bisherigen vergleichbar.
- **Niemand muss warten:** Eine Antwort während der Bewegung beendet sie sofort. Liegt sie vor dem Start der Zeit, zählt die Zeit seit Beginn der Bewegung. Die alte Karte fliegt weg, während die neue schon kommt.
- **Kleine Rückmeldungen** wie im Prototyp: Die Karte pulsiert bei richtig und wackelt bei falsch, ein Stapel federt, wenn eine Karte landet. Auch sie entfallen bei „aus“.
- **Auto-Weiter:** Die eingestellten Wartezeiten bleiben, danach beginnt die Bewegung.

## 6. Zustände

- **Vor dem Start, in der Pause und am Ende** stehen die Texte von heute **unter** dem Griffbrett, wie im Prototyp. Zwischen den Stapeln wäre dafür bis etwa 1100 px Breite zu wenig Platz, und das Griffbrett würde beim Start springen. So bleibt die Höhe darüber immer gleich.
- **Stapel vor dem Start:** Im Check liegen die fälligen Karten auf „Offen“, sonst alle Karten auf ihren Stapeln. Nach dem Ende bleiben die Stapel des Durchgangs liegen.
- **Pause:** Eine offene Frage wird verdeckt. Ist die Karte schon beantwortet, wird sie weggenommen. Beim Fortsetzen dreht sie sich wieder um, und die Zeit beginnt neu wie heute.
- **Esc:** Die Karte verschwindet ohne Bewegung, und die Stapel zeigen den Stand wie vor einem neuen Start. Im Check liegt dann auf „Offen“, was noch fällig ist.
- **Korrektur einer Gitarrenantwort:** Rand und Zeile ändern sich auf der Karte, weggelegt wird sie erst beim Weitergehen.
- **Anderer Kartentyp oder andere Eingabe:** Eine offene Karte verschwindet ohne Bewegung, dann kommt die neue vom Stapel.
- **Andere Zielzeit:** Die Stapel werden ohne Bewegung neu gezählt.
- **Schmale Bildschirme:** Die Stapel liegen über der Karte, damit die Frage direkt am Griffbrett bleibt.
- **Vorlesen:** Jeder Stapel hat Name und Anzahl als Text. Fliegende Karten sind für Screenreader unsichtbar.

## 7. Bauweise

- `ui/card-table.ts` (neu): Stapel, Karte und Bewegung. Kennt weder Modi noch Lernstand.
- `core/piles.ts` (neu, ohne DOM): auf welchen Stapel eine Karte je Modus gehört und wie viele dort liegen.
- `ui/session.ts`: ruft beides auf. Die bisherige Anzeige der Frage und der Balken des Checks entfallen.
- `core/store.ts`: `settings.cardMotion` mit Prüfung und Startwert. `DB_VERSION` bleibt gleich, weil Einstellungen als ein Wert gespeichert werden.
- `ui/i18n.ts` (de und en), `styles.css` der Notes.

**Tests:** Zuordnung zu Stapeln an den Rundungsgrenzen, Anzahlen ohne die Karte in der Mitte, Beginn der Zeitmessung, Antwort während der Bewegung, „aus“ und weniger Bewegung, Freischalten, Pause, Esc, Korrektur, Aufräumen beim Verlassen der Seite. Danach Sichtprüfung in beiden Designs und mehreren Breiten.

## 8. Grenzen

- Die Seite wird oben höher als heute. Griffbrett und Tasten rutschen um etwa 60 bis 80 Pixel nach unten, auf dem Handy um knapp 190, weil die Stapel dort über der Karte liegen.
- Bei „Bild → Name“ steht die eigentliche Frage auf dem Griffbrett, die Karte zeigt nur ein „?“.
- „Diese Woche“ bleibt oft leer, weil sitzende Karten meist erst nach Wochen wiederkommen.
