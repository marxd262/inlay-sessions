# Stimmgerät in der Werkzeugleiste – Design

Status: am 2026-12-14 vom Nutzer freigegeben. Schritt 2 aus `2026-12-14-werkzeugleiste-design.md`. Vorlage ist der Prototyp `.superpowers/prototypes/stimmgeraet/` (nicht im Repo).

Mit **(C)** markierte Punkte sind Claudes Vorschläge und können korrigiert werden.

## 1. Wozu

Stimmen, ohne die Seite zu verlassen, auf der man gerade übt. Heute gibt es ein richtiges Stimmgerät nur unter Allgemein › Gitarre. Die kleinen Anzeigen auf den Übungsseiten reichen zum Nachsehen, nicht zum genauen Stimmen.

**Vom Nutzer entschieden (2026-12-14):**
- Minimalistisch: oben der kleine Strich über einer Linie, wie bisher auf der Gitarren-Seite.
- Darunter ein Strobe mit drei Streifen.
- Keine Saitenreihe, keine Rundskala, keine Hertz-Angabe.
- Eine laufende Übung pausiert, damit das Stimmen nicht als Antwort zählt.

**Anti-Ziele:**
- Töne vom Stimmen landen in einer Auswertung oder im Lernstand.
- Das Mikrofon bleibt offen, obwohl niemand es braucht.
- Der Strobe zappelt, obwohl die Saite ruhig klingt.

**Nicht-Ziele:** Stimmungen und Zielsaiten (es erkennt den nächsten Halbton), Referenztöne, Änderungen an der Gitarren-Seite.

**Nachtrag (2026-12-14, vom Nutzer entschieden):** Die kleinen Stimmanzeigen in den Eingangszeilen entfallen. Notes und die Vibrato-Übungen zeigen dort nur noch den erkannten Ton. „Frei spielen“ und der Bend Coach zeigen ihn groß über der Kurve.

## 2. Das Feld

```
 Stimmgerät
            A₂
         +18 Cent
 ─────────────┆────▎──────────
  ▬▬  ▬▬  ▬▬  ▬▬  ▬▬  ▬▬  ▬▬
  ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪ ▪
  ················
```

- **Note** mit Oktave, in der eingestellten Schreibweise, Halbtöne mit ♯.
- **Abweichung** in Cent. Ab ±3 Cent steht dort „stimmt“, und Note, Strich und Strobe werden grün. Das Ergebnis steht also nie nur in der Farbe.
- **Strich:** links zu tief, rechts zu hoch, die ganze Linie sind −50 bis +50 Cent.
- **Strobe:** Er läuft nach rechts, wenn der Ton zu hoch ist, und nach links, wenn er zu tief ist, umso langsamer, je näher man kommt. Unter 0,7 Cent steht er still. Er ist damit genauer als „stimmt“: In diesem Bereich wandert er noch, bis es wirklich passt.
- **Ohne Ton:** „Spiel eine Saite“, der Strich ist weg, der Strobe steht blass.
- **Kammerton:** Es gilt der eingestellte (Allgemein › Gitarre). Weicht er von 440 Hz ab, steht er klein neben der Überschrift, damit sich niemand über ein anderes Stimmgerät wundert. **(C)**
- **Weniger Bewegung** im Betriebssystem: Der Strobe entfällt, Strich und Cent-Zahl reichen zum Stimmen. **(C)**

## 3. Zuhören

- Das Mikrofon geht auf, wenn das Feld aufgeht, und wird beim Schließen wieder freigegeben. Hört die Seite ohnehin zu, teilen sich beide den Eingang, wie heute schon alle Seiten.
- Gerät, Kanal, Schwelle und Erkennung kommen aus Allgemein › Gitarre. Das Stimmgerät ändert daran nichts, auch nicht, wenn das gespeicherte Gerät fehlt und es auf das Standardgerät ausweicht.
- Fehler (verweigert, belegt, getrennt, nicht gefunden) stehen mit den vorhandenen Texten im Feld, dazu ein Link zur Gitarren-Seite.
- **Feinere Werte:** Die Erkennung rundet heute auf ganze Cent. Für den Strobe rechnet das Stimmgerät selbst aus der Frequenz, ohne zu runden. Für alle anderen bleibt es, wie es ist.
- **Ruhe:** Der Strich mittelt die letzten 8 Messungen, der Strobe die letzten 16, weil er auch kleine Schwankungen zeigen würde. Der Strich gleitet in etwa 60 ms zum neuen Wert, eine neue Note springt sofort an ihren Platz.

## 4. Die Übung pausiert

Öffnet sich das Stimmgerät, sagt der Rahmen der Seite Bescheid. Jede Seite weiß selbst, was das für sie heißt:

| Seite | beim Öffnen | beim Schließen |
|---|---|---|
| Karten, Schwachstellen, Täglicher Check | Pause wie mit P | bleibt pausiert, weiter mit Leertaste |
| Drill | hält an wie mit der Leertaste | bleibt stehen |
| Drill, Schritt 1 ohne Metronom mit Gitarre | folgt den Anschlägen nicht mehr | folgt von selbst weiter, denn auch dort gibt es keinen Startknopf |
| Vibrato-Übung | bricht den laufenden Versuch ab, ohne ihn zu speichern | bleibt stehen |
| Vibrato frei, Bend Coach | misst nicht mehr, ein laufender Klick verstummt | misst und klickt von selbst weiter |
| Metronom | hält an, sein Klick würde mitgehört | bleibt stehen |
| alle anderen | nichts | nichts |

- **Vibrato frei und Bend Coach:** Ein Ton, der beim Öffnen gerade klingt, wird verworfen. Nach dem Schließen wird erst wieder gemessen, wenn die Saite verklungen ist. Sonst stünde das Stimmen als Versuch in der Tabelle.
- **Leertaste bei offenem Stimmgerät:** Sie schließt es und startet die Übung weiter, in einem Druck. Sonst würden Stimmgerät und Übung gleichzeitig zuhören. **(C)**
- Beim Seitenwechsel geht das Feld wie alle anderen zu. Die alte Seite beginnt dabei nicht noch einmal zu messen.
- Die Übungszeit läuft während des Stimmens nicht automatisch weiter. Stoppuhr und Timer schon.

## 5. Leiste auf dem Handy

Der neue Platz macht die Leiste 40 px breiter. Zeigen bis 480 px Breite zwei Plätze einen Wert, entfällt deshalb der Punkt der Übungszeit ganz. Sonst ragte sie mit zwei Zeiten über einer Stunde auf 360 px wieder hinaus.

## 6. Bauweise

**Ansätze**
- **Gewählt: Die Seite meldet beim Rahmen an, was sie beim Stimmen tun will.** Eine neue Funktion im Seitenkontext, `onHold`. Der Rahmen vergisst sie beim Seitenwechsel. Das Metronom in Schritt 3 braucht dasselbe in die andere Richtung.
- **Verworfen: Leertaste oder P vortäuschen.** Das hinge am Zustand der Seite und würde manche Übung starten statt anhalten.
- **Verworfen: Nur das Mikrofon umschalten.** Dann liefe die Zeit einer offenen Frage weiter.

**Teile**
- `src/shell/tuner.ts` (neu): der Platz und sein Feld, öffnet und schließt den Eingang, zeichnet.
- `src/shared/audio/tuning.ts` (neu, ohne DOM): aus Messungen werden Note, gemittelte Abweichung und Lauf des Strobes. Nutzt den vorhandenen `NoteTracker`.
- `bar.ts`: Ein Feld erfährt, wenn es zugeht. Mehr kommt nicht dazu.
- `types.ts`, `boot.ts`: `onHold` im Seitenkontext.
- Seiten: `session.ts`, `drill.ts`, `exercises.ts`, `free.ts`, `measure.ts`, `page.ts` melden sich an.
- Texte in de und en, CSS bei der Leiste.

Gespeichert wird nichts Neues.

**Tests:** Mittelung und Lauf des Strobes mit erzeugten Tönen einschließlich halber Cent, Oktavsprünge, Kammerton; Eingang auf und zu, auch wenn das Feld schon wieder zu ist, bevor der Browser fragt; jeder Fehlertext; jede Seite aus der Tabelle in §4, besonders dass beim Stimmen weder Antworten noch Versuche gespeichert werden; Leertaste. Danach Sichtprüfung in Edge **und Firefox**, hell, dunkel und schmal, und ein Test des Nutzers mit echter Gitarre.

## 7. Grenzen

- Unter 60 Hz erkennt die App keine Töne. Die tiefe E-Saite hat 82 Hz, Drop C (65 Hz) ging im Versuch noch. Eine siebte Saite in H (62 Hz) liegt knapp darüber; mit erzeugten Tönen wird sie erkannt.
- Während eine Kalibrierung auf der Gitarren-Seite läuft, sollte man nicht stimmen. Das wird nicht verhindert.
- Der Strobe ist nachgerechnet, kein echtes Stroboskop. Er ist so genau wie die Tonerkennung. Mit erzeugten, saitenähnlichen Tönen (H₁ bis E₄) gemessen zeigt er kurz nach dem Anschlag bis 1,3 Cent über dem Grundton und nähert sich ihm beim Ausklingen auf 0,1 bis 0,3 Cent, ohne Ausreißer. Mit einer echten Gitarre ist das noch nicht gemessen.
