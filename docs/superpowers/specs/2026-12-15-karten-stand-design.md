# Karten: der Stand auf einen Blick

Stand: 2026-12-15. Prototyp: `.superpowers/prototypes/karten-stand/` (nicht im Repo).

## Warum

Beim Üben im Karten-Modus kamen gefühlt immer dieselben Karten. In der Pause wollte der Nutzer nachsehen, woran das liegt, wie der Stand ist und woran er arbeiten sollte. Die Antworten standen zwar da, aber als kleine Texte unter dem Griffbrett ("Nächste: …", "Fehlt (sitzt noch nicht): …", "Voraussichtlich …") und als Heatmap, deren wichtige Werte erst beim Hovern erscheinen. Für die meisten Karten reicht der Überblick; bei den Karten, auf die es gerade ankommt, nervt das Hovern.

Was die App dabei verschweigt: Sie zieht langsame und falsch beantwortete Karten absichtlich öfter (Gewicht bis 5×, mal Fehler), und neue Karten gibt es erst, wenn **alle** freigeschalteten Karten einer Richtung sitzen. Die paar wackeligen Karten halten also das Freischalten auf und kommen zugleich ständig dran.

## Ziel

Die Auswertung im Karten-Modus beantwortet auf einen Blick, je Richtung:

1. Welche Karte als nächste frei wird und wie weit es bis dahin ist.
2. Welche Karten bremsen, warum, und dass sie deshalb so oft kommen.
3. Was jeder dieser Karten noch fehlt.

Die bremsenden Karten stehen auf dem Griffbrett beschriftet, ohne Hovern.

## Nicht-Ziele

- Keine Änderung an der Freischaltregel und an den Gewichten der Kartenauswahl. (Im Prototyp fiel auf: Eine schnelle Karte, der nur noch die dritte Antwort fehlt, wird selten gezogen, das Freischalten dauert trotzdem lange. Ob die Auswahl solche Karten bevorzugen soll, ist eine eigene Entscheidung, nicht Teil dieser Arbeit.)
- Täglicher Check und Weak Spots behalten ihre Auswertung.
- Die Startseite ("Stand" mit Heatmap) bleibt, wie sie ist.
- Zonen und "Alle Stellen" behalten ihren bisherigen kurzen Abschnitt in der Auswertung.

## Vom Nutzer entschieden

- Die Pause zeigt statt der kleinen Texte eine deutliche Ansicht, wie im Prototyp: je Richtung ein Block, darunter das Griffbrett. ("passt")
- Je Richtung: nächste Karte, Balken mit einem Feld pro freier Karte (gefüllt = sitzt, umrandet = sitzt noch nicht, gestrichelt = die nächste), Zeile "13 von 17 sitzen · 4 fehlen noch · voraussichtlich in ca. 29 Antworten".
- "Diese 4 bremsen – sie kommen in etwa 4 von 10 Ziehungen", darunter eine Zeile je bremsender Karte: Stelle und Ton, Zeit gegen Ziel als Balken mit Zielstrich, Grund (noch nie gefragt / erst n von 3 Antworten / zu langsam / n Fehler zuletzt), was noch fehlt ("noch ca. 2 Antworten", "nicht absehbar").
- Auf dem Griffbrett tragen die bremsenden Karten ihren Ton sichtbar; die nächste Karte hat den gestrichelten Ring. Fährt man über eine Zeile, wird ihre Stelle hervorgehoben.
- Eine Karte, die noch nie gefragt wurde, zählt für die Prognose mit ihren drei nötigen Antworten, statt die ganze Prognose "noch nicht absehbar" zu machen. (Im Prototyp so gezeigt, vom Nutzer mit "passt" angenommen.)

## Meine Entscheidungen (zum Prüfen)

- **Wann sichtbar:** wie die bisherige Auswertung, also nach jeder Antwort unter dem Griffbrett und in der Pause (die letzte Auswertung). Nur ihr Inhalt im Karten-Modus wird ersetzt; so bleibt eine Stelle für den Stand, und die Pause zeigt ihn ohne Extra-Schritt.
- **Richtungen:** nur die aktiven (die gewählten Kartentypen Bild → Name / Name → Bild), nebeneinander, auf schmalen Bildschirmen untereinander.
- **Höchstens sechs Zeilen** je Richtung, darunter "… und N weitere". Am Anfang bremsen alle Karten; eine lange Liste wäre wieder unscheinbar.
- **"in etwa X von 10 Ziehungen"** ist der Anteil der bremsenden Karten am Gesamtgewicht der freien Karten (dieselben Gewichte wie die Auswahl), auf Zehntel gerundet; unter einem Zehntel heißt es "zurzeit selten dran". Erzwungene Wiederholungen nach einem Fehler zählen nicht mit; das Wort "etwa" deckt das.
- **Zeitbalken:** Skala 0 bis doppeltes Ziel, Zielstrich in der Mitte, Füllung in der Heatmap-Farbe der Karte; ohne Antwort leer mit "–".
- **Griffbrett:** Ein Schalter wählt die Richtung (nur aktive Richtungen); Vorgabe wie bisher die Richtung der gefragten Karte (Text → Name zeigt weiter seine eigene Heatmap, ohne Beschriftung, weil sie nicht über das Freischalten entscheidet). Fährt man über eine Zeile, wechselt das Griffbrett zu deren Richtung und hebt die Stelle hervor. Das Hovern der Heatmap-Punkte mit Popup bleibt.
- **Sichtbare Beschriftung** ist neu im geteilten Griffbrett: `Mark.tag` (Text auf dem Punkt, Punkt mit durchgezogenem Rand) und `Mark.hot` (dickerer Rand). `Mark.label` bleibt der Tooltip.
- **Kein Vorsagen:** Pausiert man, während eine Karte gefragt ist, zeigt ihre Zeile und ihr Punkt "?" statt des Tons.
- Die bisherigen Texte "Nächste:", "Fehlt (sitzt noch nicht):", "Voraussichtlich …" und "Alle freigeschalteten Karten sitzen." entfallen im Karten-Modus; ihre Strings werden durch die neuen ersetzt (de und en).

## Was bleibt dem Bauenden

Genaue Abstände, die Anordnung der Zeilenspalten, Schriftgrößen im Rahmen der Tokens; die englischen Texte.

## Erweiterung: den Stand ohne Pause sehen

Nach dem ersten Ausprobieren: Die Ansicht ist gut, soll aber schneller zu sehen sein, nicht nur nach Pause.

- **Karten-Seite vor dem Start** (vom Nutzer bestätigt): Bevor eine Runde läuft, steht der Stand unter dem Griffbrett, genau wie in der Pause. Mit dem Start verschwindet er; nach jeder Antwort, in der Pause und nach dem Beenden ist er wieder da. Nur im Karten-Modus; Täglicher Check und Weak Spots bleiben, wie sie sind.
- **Fortschritt-Seite** (vom Nutzer bestätigt): Bei Bild → Name und Name → Bild ersetzt der Stand-Block die bisherige Überschrift (er nennt Richtung, frei und Ziel selbst); das Griffbrett darunter trägt die Beschriftung der bremsenden Karten und den Ring der nächsten. Text → Name, Zonen und Alle Stellen bleiben. Die Ziehungsanteile beziehen sich auf die im Karten-Modus gewählten Kartentypen.
- **Startseite** bleibt vorerst, wie sie ist.
- Meine Entscheidung: Auf der Fortschritt-Seite gibt es kein Hervorheben beim Darüberfahren und keinen Richtungsschalter; jede Richtung hat dort ihr eigenes Griffbrett.
