# Aufnahme in der Werkzeugleiste – Design

Status: am 2026-12-15 vom Nutzer freigegeben. Ersetzt Schritt 3 (Metronom) aus `2026-12-14-werkzeugleiste-design.md`: Ein Metronom in der Leiste wurde verworfen, weil die Übungen, die einen Klick brauchen, ihren eigenen haben. Vorlage ist der Prototyp `.superpowers/prototypes/aufnahme/` (nicht im Repo).

Mit **(C)** markierte Punkte sind Claudes Vorschläge und können korrigiert werden.

## 1. Wozu

Sich beim Üben selbst zuhören. Die App sagt, wie breit ein Vibrato war oder wie genau ein Bend traf, aber nicht, wie es klang. Aufnehmen, stoppen, gleich anhören, auf jeder Seite, ohne sie zu verlassen.

**Vom Nutzer entschieden (2026-12-14/15):**
- Ein Platz in der Leiste: aufnehmen, stoppen, anhören.
- Beim Aufnehmen steht in der Mitte ein Strich. Von rechts läuft ein Band mit einer Nulllinie ein, der Strich schreibt das Signal darauf, links davon steht das Aufgenommene.
- Lautstärke und langsameres Anhören (100, 75, 50 %) gibt es nur, wenn eine Aufnahme da ist.
- Verwerfen, ohne eine neue zu starten.

**Anti-Ziele:**
- Eine Dateiverwaltung: Es gibt nur die letzte Aufnahme, und sie wird nicht gespeichert.
- Die Seite misst den Lautsprecher mit, während die Aufnahme abspielt.
- Das Mikrofon bleibt offen, obwohl niemand aufnimmt.
- Das Feld springt in der Höhe, wenn sich der Zustand ändert.

**Nicht-Ziele:** Speichern oder Herunterladen der Aufnahme, mehrere Aufnahmen, Schnitt, Schleifen, Aufnahme mit Effekten, ein Eingangspegel-Regler.

## 2. Der Platz in der Leiste

```
Ruhe:        … │ ⏱  ⌛  ⑂  ○ │ ⌄
Aufnahme:    … │ ⏱  ⌛  ⑂  ● 0:23 ■ │ ⌄        ● rot
Aufnahme da: … │ ⏱  ⌛  ⑂  ○ 0:42 ▶ │ ⌄
Spielt:      … │ ⏱  ⌛  ⑂  ○ 0:12 ⏸ │ ⌄        ○ in der Akzentfarbe, wie laufende Uhren
```

- Der Knopf neben der Zeit stoppt die Aufnahme oder spielt ab und hält an. Das Feld muss dafür nicht offen sein.
- Rot ist der Punkt nur beim Aufnehmen. Das ist die eine Stelle, an der Rot „läuft gerade mit“ heißt. **(C)**
- Eingeklappt zeigt die Pille die Aufnahme wie die anderen laufenden Uhren.

## 3. Das Feld

```
 Aufnahme
            0:23                          0:12 / 0:42
 ║║║║▌▌║║║║║▌▐┃·················       ████████████┃░░░░░░░░░░░
      Die Übung läuft weiter            Die Übung wartet, solange es spielt
          [■ Stopp]                    [⏸ Pause] [● Neu] [🗑]
                                        Lautstärke ━━━━━━━●━━  80 %
                                        Tempo     [100 %][75 %][50 %]
```

| Zustand | Zeit | Band | Zeile | Knöpfe |
|---|---|---|---|---|
| leer | 0:00, blass | Nulllinie, kein Strich | Höchstens 5 Minuten | Aufnehmen |
| nimmt auf | läuft | Strich rot in der Mitte, rechts Nulllinie, links die letzten 2,4 s (ein Balken je 50 ms) | Die Übung läuft weiter | Stopp |
| Aufnahme da | Stelle / Länge | die ganze Aufnahme, Strich an der Stelle, Gespieltes hell; ein Klick springt dorthin und spielt | Neu ersetzt diese Aufnahme | Anhören, Neu, Verwerfen |
| spielt | Stelle / Länge | wie oben | Die Übung wartet, solange es spielt | Pause, Neu, Verwerfen |

- Lautstärke 0–100 %, anfangs 80 %, wie beim Metronom. Tempo 100, 75, 50 % bei gleicher Tonhöhe. Beides bleibt bis zum Schließen der App, wird nicht gespeichert. **(C)**
- Lautstärke und Tempo sind unsichtbar, solange keine Aufnahme da ist, halten aber ihren Platz. So bleibt das Feld in allen Zuständen gleich hoch.
- „Neu“ und Verwerfen fragen nicht nach.
- Nach 5 Minuten hört die Aufnahme von selbst auf und bleibt erhalten.
- Das Band zeigt die Lautstärke als Wurzel des Spitzenwerts, damit leise Stellen sichtbar bleiben. **(C)**

## 4. Aufnehmen

- Aufgenommen wird der Gitarreneingang aus Allgemein › Gitarre (Gerät und Kanal), über den gemeinsamen Eingang und seine lückenlose Aufzeichnung, die Vibrato und Bends schon nutzen. Hört die Seite ohnehin zu, teilen sich beide den Eingang.
- Der Eingang geht beim Start der Aufnahme auf und beim Stopp wieder zu. Ohne Aufnahme bleibt das Mikrofon zu, auch wenn das Feld offen ist.
- **Die Seite läuft beim Aufnehmen weiter wie sonst.** Darum geht es ja: üben und dabei aufnehmen.
- Die Aufnahme läuft auch weiter, wenn man die Seite oder das Werkzeug wechselt oder das Feld schließt. **(C)**
- Fehler (verweigert, belegt, nicht gefunden) stehen mit den Texten des Stimmgeräts im Feld, dazu der Link zur Gitarren-Seite. Geht der Eingang während der Aufnahme verloren, hört sie dort auf, und das Bisherige bleibt. **(C)**
- Die Aufnahme liegt nur im Arbeitsspeicher, als 16-Bit-Mono in der Abtastrate des Eingangs. Fünf Minuten bei 48 kHz sind knapp 29 MB.

## 5. Anhören

- Abgespielt wird über den normalen Audioausgang des Browsers.
- **Die Seite wartet, solange es spielt**, genau wie beim Stimmgerät (`onHold`, Tabelle in `2026-12-14-stimmgeraet-design.md` §4). Sonst würde sie über ein Mikrofon den Lautsprecher messen.
- Wechselt man die Seite, hört das Abspielen auf. Die neue Seite soll nicht angehalten beginnen. **(C)**
- Die Leertaste hält das Abspielen an und geht dann an die Seite weiter, wie beim Stimmgerät. **(C)**
- Stimmgerät und Abspielen können gleichzeitig laufen (das Feld des Stimmgeräts öffnet sich, der Knopf in der Leiste spielt weiter). Die Seite wartet, bis beide fertig sind.
- Die Übungszeit läuft beim Anhören nicht automatisch weiter, weil die Seite wartet. Stoppuhr und Timer schon.

## 6. Bauweise

**Ansätze**
- **Gewählt: Aufnehmen über den gemeinsamen Eingang, Abspielen über ein `<audio>`-Element.** Die lückenlose Aufzeichnung gibt es schon. `<audio>` kann Lautstärke, Tempo bei gleicher Tonhöhe und Springen von sich aus. Im Prototyp lief es aus einer Datei (`file://`) in Edge.
- **Verworfen: `MediaRecorder`.** Er nähme den ganzen Eingang auf statt des eingestellten Kanals, und das Band müsste trotzdem extra gerechnet werden.
- **Verworfen: Abspielen über den Audio-Kontext des Eingangs.** Tempo bei gleicher Tonhöhe müsste man selbst bauen, und das Abspielen hinge am Eingang.
- **Verworfen: Immer die letzten 30 Sekunden mitschneiden.** Das Mikrofon wäre dauernd offen, auch auf Seiten, die es nicht brauchen.

**Teile**
- `src/shared/audio/take.ts` (neu, ohne DOM): sammelt Abschnitte als 16 Bit, merkt sich Spitzen je 10 ms, baut die WAV-Datei, rechnet die Balken für Band und Übersicht.
- `src/shell/recorder.ts` (neu): der Platz und sein Feld, Eingang auf und zu, Abspielen, Leertaste. Wird in `boot.ts` **einmal** gebaut, damit die Aufnahme einen Neuaufbau der Leiste (Sprache) übersteht.
- `bar.ts`: Ein Platz kann Symbol und Text seines Knopfs selbst bestimmen und eine Markierung tragen (rot beim Aufnehmen). Mehr kommt nicht dazu.
- `boot.ts`: `onHold` zählt die Gründe zum Warten (Stimmgerät, Abspielen). Die Seite hört `true` beim ersten und `false` beim letzten.
- Die Fehlertexte von Stimmgerät und Aufnahme kommen aus einer gemeinsamen Funktion.
- Texte in de und en, CSS bei der Leiste.

Gespeichert wird nichts.

**Tests:** Balken, Spitzen, WAV-Kopf und 16-Bit-Grenzen mit erzeugten Tönen; die 5-Minuten-Grenze; Eingang auf und zu, auch wenn die Aufnahme stoppt, bevor der Browser fragt; Fehler und verlorener Eingang; Abspielen hält die Seite an, Stimmgerät und Abspielen zusammen; Seitenwechsel beim Abspielen und beim Aufnehmen; Neuaufbau der Leiste; Leertaste. Danach Sichtprüfung in Edge **und Firefox**, hell, dunkel und schmal, und ein Test des Nutzers mit echter Gitarre.

## 7. Grenzen

- Aufgenommen wird, was am eingestellten Kanal ankommt. Kommt das Signal trocken aus dem Helix, klingt auch die Aufnahme trocken.
- Die Lautstärke kann nicht lauter als das Original. Eine leise, trockene Aufnahme bleibt leise.
- Fällt der Browser auf den alten Aufnahmeweg zurück (ohne AudioWorklet), kann die Aufnahme kleine Lücken haben, wie die Messung auch.
- Mit Lautsprechern statt Kopfhörern nimmt ein Mikrofon auch die Klicks der Übung auf. Das ist gewollt.
