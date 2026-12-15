# Inlay Timing Coach: Grundbeat und Reihe P (Pausen im Klick)

Stand 2026-12-15. Erstes Spec des Timing Coach. Prototypen (nicht im Repo, nur lokal):
`.superpowers/prototypes/timing/timing.html` (Grundbeat und P3), `.superpowers/prototypes/timing-vis/` (verworfene Ansichten).

## Wozu

Der Nutzer spielt im Grundsatz sauber im Takt. Zwei Dinge bringen ihn heraus:
- **Längere Pausen im Klick:** Er driftet, wenn der Klick über mehrere Takte schweigt.
- **Wechsel im Rhythmus:** Ein Wechsel des Notenwerts (etwa von Ganzen auf Achtel) oder des Tempos bringt ihn aus dem Takt.

Der Timing Coach misst beides, mit einer festen Übungsreihe und einstellbarem Tempo. Dieses Spec deckt den **Grundbeat** und die **Reihe P** ab. Die Reihe W (Wechsel) bekommt ein eigenes Spec.

Der **Grundbeat** ist bewusst einfach: Viertel zum Klick. Er ist ein Spiegel ohne Bestehen. Er zeigt, wo der Nutzer liegt (früh oder spät, in ms) und wie stark er streut. Dieser Wert ist zugleich der **Bezug**: Die anderen Übungen messen gegen die eigene Lage des Nutzers, nicht gegen den genauen Klick. Wer von Natur aus 10 ms vor dem Klick spielt, hat einen Stil und keinen Fehler. In den Übungen zählt nur, was die Pause mit ihm macht.

## Ziele

- Ein neues Werkzeug `timing` („Inlay Timing Coach“), aufgebaut wie der Vibrato Coach. Es läuft im Toolkit und als eigene Datei `dist/timing.html`.
- Grundbeat: Lage, Streuung, Anschläge und der Bezug für heute.
- Reihe P mit den Stufen P1 bis P5. Jede Runde misst die Wiedereinstiege nach den Pausen, das Tempo ohne Klick und die erkannten Anschläge, und sagt, ob die Runde bestanden ist.
- Drei Eingaben: Gitarre, Maus und Tasten.
- Runden werden gespeichert, damit Bestehen („3 in Folge“) und der Bezug des Tages funktionieren.

## Nicht in diesem Spec

- Die Reihe W, also Wechsel von Notenwert oder Tempo (eigenes Spec).
- P6 (Klick nur auf der Eins) und P7 (Klick nur auf 2 und 4). Sie haben keine Pause und keinen Wiedereinstieg und brauchen eine eigene Auswertung.
- Achtel in den Pausen. In P1 bis P5 werden nur Viertel gespielt.
- Eine Verlaufsseite über Tage. Die Runden werden aber so gespeichert, dass sie später möglich ist.
- Andere Ansichten als Raster und Lage-Lineal. Der Nutzer hat sich gegen Uhr, Pausen übereinander, zwei Spuren, Tempokurve und Anhören mit Klick entschieden.

## Was nicht passieren darf

- **In der Pause bewegt sich etwas auf dem Bildschirm** (Punkte, Lauf-Strich, Beat-Anzeige, Taktleiste). Jede Bewegung wäre ein Taktgeber und verfälscht die Messung. Entscheidung des Nutzers: In der Pause ist nichts zu sehen.
- **Ein Anschlag wird dem falschen Schlag zugeordnet** und erzeugt so eine Abweichung, die es nicht gibt.
- **Der Coach urteilt über die Lage.** Früh oder spät im Grundbeat ist ein Spiegel und kein Fehler.

## Ansätze

1. **Eigenes Werkzeug `src/tools/timing/` nach dem Muster des Vibrato Coach** (gewählt). Es nutzt den gemeinsamen Eingang über die Messschicht (`engine`), die Klick-Wiedergabe (`playClicks`/`fromList`) und die Kalibrierung aus Allgemein. Kosten: ein neues Werkzeug mit eigenem Build-Ziel. Dafür hält es die Grenzen ein: Kein Werkzeug importiert ein anderes.
2. **Als Übungen im Vibrato Coach.** Verworfen: Dort geht es um Tonhöhe und Vibrato, und Reihe, Fortschritt und Seiten würden vermischt.
3. **Als Modus im Metronom.** Verworfen: Das Metronom misst nichts, und es bräuchte Eingang, Auswertung und gespeicherte Runden.

## Entscheidungen des Nutzers

- Ansicht: Das **Raster** ist die Hauptansicht. Beim Grundbeat kommt das **Lage-Lineal** dazu, das kleine Histogramm entfällt.
- **In der Pause ist nichts zu sehen.**
- Eingabe per **Gitarre** und per **Mausklick**. Die Buchstabentaste aus dem Prototyp bleibt als dritte Eingabe.
- **Die Werkzeugleiste während einer Runde:** „Während eine Übung läuft, wird die Sekundenanzeige mit einem schwarzen Balken unkenntlich gemacht.“
- **Bestehen bei jedem Tempo:** Eine bestandene Runde zählt für „3 in Folge“, egal bei welchem Tempo und mit welcher Eingabe sie gespielt wurde (wie im Vibrato Coach).
- Unter dem Raster von P stehen die Kacheln **Tempo ohne Klick**, **Größter Wiedereinstieg** und **Anschläge**. Die Kachel „Drift ohne Klick“ entfällt.
- Grundbeat als Bezug, feste Übungsreihe, einstellbares Tempo.

## Aufbau

### Routen und Seiten

| Route | Seite |
|---|---|
| `#/timing` | Start: Karte „Grundbeat“ mit dem Bezug von heute, darunter die Reihe P als Liste mit Fortschritt (wie die Übungsliste im Vibrato Coach) |
| `#/timing/grundbeat` | Die Grundbeat-Seite |
| `#/timing/uebung/<id>` | Eine Übung der Reihe P (`p1` … `p5`) |

Übungsbereiche für die Übungszeit: `grundbeat` und `pausen`, dazu `other` für die Startseite. Die Farben sind `--tool-grundbeat` und `--tool-pausen` im Stylesheet des Werkzeugs.

### Die Übungen

Ein Takt hat 4 Viertel. Jede Runde beginnt mit einem Takt Einzählen (Klick, keine Wertung). „K“ steht für einen Takt mit Klick, „P“ für einen Takt ohne Klick (Pause). Jede Runde endet mit Takten mit Klick, damit auch die letzte Pause einen Wiedereinstieg hat.

| id | Titel (de) | Takte nach dem Einzählen |
|---|---|---|
| `grund` | Grundbeat | 8 × K |
| `p1` | Zwei Takte Klick, ein Takt Pause | (K K P) × 4, dann K K |
| `p2` | Zwei Takte Klick, zwei Takte Pause | (K K P P) × 4, dann K K |
| `p3` | Zwei Takte Klick, vier Takte Pause | (K K P P P P) × 3, dann K K |
| `p4` | Zwei Takte Klick, acht Takte Pause | (K K P×8) × 2, dann K K |
| `p5` | Ein Takt Klick, sechzehn Takte Pause | K P×16, dann K |

- Tempo: 40 bis 160 BPM, Vorgabe 80. Der Nutzer stellt es mit dem gemeinsamen `stepper` ein (Schritte 1 und 5). Gespeichert wird ein gemeinsames Tempo für alle Seiten des Werkzeugs.
- Gespielt wird auf jeden Schlag eine Viertel, auch in der Pause.
- Die Eins jedes Takts mit Klick hat einen Akzent. Das Einzählen klingt wie im Vibrato Coach (`countIn: true`).

### Eingaben

Gewählt wird mit einem Umschalter im Kopf jeder Übungsseite: **Gitarre | Maus | Tasten**. Gespeichert ist die Wahl in `settings.input` (`"guitar" | "mouse" | "keys"`), Vorgabe `"mouse"`, weil das ohne Einrichtung geht. Gezählt wird nur die gewählte Eingabe: Mit „Maus“ zählen keine Tasten, und umgekehrt.

- **Gitarre:**
  - Eingang: Die Messschicht (`engine`) läuft auf dem gemeinsamen Eingang, mit dem gespeicherten Gerät und Kanal. Ohne eingerichtete Gitarre (`isSetUp` falsch) zeigt die Seite die Eingabezeile der Messschicht (`inputRow`), wie der Vibrato Coach.
  - Anschläge: Ein Frame-Analyzer (`createFrameAnalyzer`) liefert Frames. Ein Anschlag ist der Zeitpunkt, an dem der kurze RMS-Wert die Schwelle `threshold(floorRms)` überschreitet oder während des Klingens um `repluckDb` springt. Das ist **dieselbe Regel wie `onsets()`** in `shared/measure/timing.ts`, mit der die Verzögerung gemessen wird. Deshalb passt die gespeicherte Verzögerung. Die Regel wird als eine gemeinsame Funktion herausgezogen, damit es sie nur einmal gibt.
  - Zeit: Die Zeit eines Anschlags ist die Frame-Zeit minus `calibration.latencySec` auf der Uhr des `AudioContext` des Eingangs. Der Klick läuft auf derselben Uhr (`engine.ctx`), darum braucht es keine Umrechnung.
  - Ohne gemessene Verzögerung: Die Seite zeigt den Hinweis aus dem Vibrato Coach (mit Link nach `#/gitarre`) und rechnet mit 0. In P hebt sich die Verzögerung auf, weil der Bezug mit derselben Verzögerung gemessen wurde. Nur die absolute Lage im Grundbeat ist dann ungenau, und der Hinweis sagt das.
  - **Mikrofon** (`inputType === "mic"`): Ein Mikrofon hört den Klick mit, und das Ausblenden des Klicks würde die Anschläge auf dem Schlag mit ausblenden. Darum verlangt die Seite Kopfhörer: ein Hinweis über dem Start-Knopf. Es gibt kein Ausblenden.
  - Gezählt werden Anschläge, nicht Töne. Gedämpfte Saiten reichen.
- **Maus und Tasten:**
  - „Maus“ zählt ein `pointerdown` (linke Taste oder Berührung) irgendwo auf der Seite. Ausgenommen sind Klicks auf `button, a, input, select, label, summary` und auf den Kopf mit den Einstellungen.
  - „Tasten“ zählt ein `keydown` einer Buchstabentaste (`/^[a-zäöü]$/i`, ohne Wiederholung, ohne Strg, Alt oder Meta).
  - Der Klick läuft auf einem eigenen `AudioContext` der Seite. Die Seite legt ihn beim ersten Start an und schließt ihn beim Verlassen.
  - Die Zeit ist `event.timeStamp` (Uhr von `performance.now()`). Ein Klick wird mit `ctxToPerfMs` auf dieselbe Uhr umgerechnet. Die Funktion zieht dafür von `src/tools/notes/drill/beat-clock.ts` nach `src/shared/clicks/clock.ts` um, und Notes importiert sie von dort.
  - Damit schnelle Klicks keinen Text markieren, ruft `pointerdown` `preventDefault()` auf.

Der **Bezug gilt je Eingabe**, denn Maus, Tasten und Gitarre haben verschiedene Verzögerungen. Ein Bezug mit der Maus taugt nicht für eine Runde mit der Gitarre.

**Während einer Runde** (vom Start bis zum Ende oder Abbruch):
- Die Eingabezeile der Gitarre ist ausgeblendet, denn ihr Pegel und ihr Signalpunkt würden sich in der Pause bewegen.
- Die Seite meldet der Shell, dass sie still sein soll (siehe „Shell: stille Leiste“).

### Auswertung (rein, ohne DOM, getestet)

Eingabe: der Plan der Runde (die Schläge mit Zeit und Klick ja oder nein) und die Liste der Anschlagszeiten, beides auf einer Uhr in ms.

- **Zuordnung:** Die Schläge werden der Reihe nach durchgegangen. Jeder Anschlag zählt höchstens für einen Schlag, und Anschläge, die keinem Schlag zugeordnet sind, werden ignoriert. Die Abweichung ist die Anschlagszeit minus die Zeit des Schlags, in ms. Ein Schlag ohne Anschlag ist `null`.
  - **Schlag mit Klick:** der nächste noch freie Anschlag innerhalb von ±½ Schlagdauer um den Schlag.
  - **Schlag in der Pause und der erste Schlag nach der Pause:** Das Fenster von ±½ Schlagdauer liegt um die **erwartete Stelle**, also die Zeit des Schlags plus die Abweichung des zuletzt gefundenen Schlags. So folgt die Zuordnung dem Spieler. Auch wenn er über eine lange Pause mehr als einen halben Schlag davonläuft, wird kein Anschlag dem Nachbarschlag zugeordnet. Ein Wiedereinstieg kann deshalb größer sein als ein halber Schlag. Im Raster steht er dann am Rand, sein Wert stimmt trotzdem.
  - Bei Gleichstand gewinnt der frühere Anschlag.
- **Grundbeat:**
  - Lage ist der Mittelwert, Streuung die Standardabweichung der Abweichungen aller gefundenen Anschläge.
  - Ein Bezug entsteht nur, wenn mindestens **24 von 32** Anschlägen erkannt sind. Sonst steht dort „Zu wenige Anschläge erkannt (n von 32)“, und es entsteht kein Bezug.
- **Bezug für P:**
  - Genommen wird die jüngste gespeicherte Grundbeat-Runde, die **heute** (lokales Datum) mit **derselben Eingabe** gespielt wurde und deren Tempo **höchstens ±15 BPM** vom Tempo der Runde abweicht.
  - Fehlt eine solche Runde, gelten Mittelwert und Streuung der Takte mit Klick dieser Runde, ohne das Einzählen und ohne den ersten Takt nach jeder Pause, denn sonst würde der Wiedereinstieg an sich selbst gemessen. Die Seite sagt das und verlinkt den Grundbeat.
- **Wiedereinstieg je Pause:** die Abweichung des ersten Schlags nach der Pause minus der Bezug. Ohne Anschlag auf diesem Schlag ist er `null`, und die Seite zeigt „kein Anschlag“.
- **Tempo ohne Klick:**
  - Je Pause wird eine Gerade durch die Abweichungen der gefundenen Schläge gelegt, über die Schlagnummer (kleinste Quadrate). Die Steigung ist die Drift in ms pro Schlag.
  - Der Mittelwert über die Pausen ergibt das Tempo: `60000 / (Schlagdauer in ms + Drift)`. Angezeigt wird es mit einer Nachkommastelle.
  - Die Richtung: Unter −0,3 ms pro Schlag heißt es „du eilst“, über +0,3 „du schleppst“, dazwischen „du hältst das Tempo“.
  - Hat keine Pause zwei gefundene Schläge, zeigt die Kachel „–“.
- **Bestanden:** Jeder Wiedereinstieg ist nicht `null`, und `|Wiedereinstieg| ≤ 30 ms`.
  - Die 30 ms sind vorläufig. In der Konfiguration steht als Quelle „UNVERIFIED: prototype value, to be set with the user's own guitar data“, und auf der Seite erscheint der Hinweis mit Sternchen wie im Vibrato Coach (`unvTag`).
  - Gezählt wird „3 in Folge“ (Vorgabe) oder „3 insgesamt“, je Übung einstellbar wie im Vibrato Coach (`passCount`), über alle Runden der Übung, egal mit welchem Tempo, welcher Eingabe und welchem Bezug.
- **Anschläge:** gefundene Schläge von allen Schlägen, ohne das Einzählen.

### Eine Übungsseite

Aufbau wie eine Übung im Vibrato Coach, mit den Bausteinen aus `styles.css`:

1. Zurück-Link, Titel mit Stufe (`P3 Zwei Takte Klick, vier Takte Pause`).
2. Kopf (`.head` mit `.fields-bar`):
   - Tempo-Stepper, Eingabe-Umschalter, bei P die Zählweise.
   - Darunter eine Zeile mit dem Bezug. Bei P etwa „Bezug: 12 ms früh ±9 ms · Grundbeat heute bei 80 BPM“ oder der Ersatztext mit Link. Beim Grundbeat steht dort die Eingabe.
   - Bei der Gitarre folgt die Eingabezeile der Messschicht.
3. **Taktleiste:**
   - Ein Kästchen je Takt: das Einzählen grau, Takte mit Klick mit vier Punkten, Pausen gestrichelt mit dem Wort „stumm“.
   - Solange der Klick läuft, ist der laufende Takt umrandet und die Punkte bis zum laufenden Schlag gefüllt. In der Pause ändert sich nichts.
   - Auf schmalen Bildschirmen (≤ 480 px) fallen Text und Punkte in den Kästchen weg.
4. **Bühne** (`.stage`):
   - Groß steht „Bereit“, „Einzählen“, „mit Klick“, „ohne Klick“, „Dein Spiegel“ (Grundbeat fertig) oder „Runde vorbei“ (P fertig).
   - Klein steht der Hinweis zur Eingabe oder in der Pause „weiterzählen, weiterspielen“.
   - Das Werkzeug kommt in die Regel `:is([data-tool="vibrato"], [data-tool="bends"]) .stage .big` in `styles.css`.
5. Beat-Anzeige (`.beats-row`) mit dem Zähler „x von 3 in Folge“ bei P. Die Beat-Anzeige steht in der Pause still.
6. **Raster** (SVG, Höhe 280 px):
   - Die x-Achse sind die Schläge, die y-Achse die Abweichung von −80 bis +80 ms, oben heißt „spät“.
   - Pausen sind grau hinterlegt (`--raised`), Linien bei ±40 und ±80.
   - Das Band zeigt den Bezug ± Streuung (`--band`), dazu die Linie des Bezugs (`--accent`) und den Klick als gestrichelte Linie bei 0.
   - Takt-Nummern stehen so dicht, wie etwa 24 px pro Nummer erlauben.
   - Punkte: Schläge mit Klick in `--text2`, Schläge ohne Klick in `--accent`. Werte außerhalb von ±80 werden an den Rand gesetzt.
   - **Während der Runde:** Nur Punkte von Schlägen mit Klick erscheinen.
   - **Nach der Runde:**
     - Jetzt erscheinen auch die Punkte der Pausen, dazu je Pause eine Linie durch die Mittelwerte der Takte.
     - Jeder Wiedereinstieg bekommt einen Ring (`--ok` oder `--bad`) und daneben seinen Wert mit Vorzeichen.
   - Darunter steht die Legende (`legend`-Baustein oder ein gleich aussehender).
7. **Nur beim Grundbeat, nach der Runde: das Lage-Lineal** (SVG, 130 px):
   - Eine Skala von −60 bis +60 ms mit „früh“ und „spät“.
   - Jeder Anschlag ist ein Strich, das Band zeigt die Lage ± Streuung, eine Linie in `--accent` die Lage, eine gestrichelte Linie den Klick.
   - Darüber steht die Überschrift „12 ms früh ±9 ms“.
8. **Ergebnis:**
   - **P:** Eine Zeile „Wiedereinstieg: Pause 1 −29 ms · …“ in `--ok` oder `--bad`. Darunter drei Kacheln (`.stats-row`): Tempo ohne Klick („80,2“, „BPM statt 80 · du eilst“), Größter Wiedereinstieg („−47 ms“, „um deinen Bezug“, beim Ersatzbezug mit dem Zusatz „(aus dieser Runde)“), Anschläge („80/80“, „erkannt“). Darunter das Urteil: „Bestanden: alle Wiedereinstiege innerhalb ±30 ms.“ oder „Noch nicht: n von m Wiedereinstiegen außerhalb ±30 ms.“
   - **Grundbeat:** Vier Kacheln: Lage, Streuung, Anschläge und „Bezug“ mit dem Bereich „65–95 BPM, gilt heute“. Darunter ein Satz, wozu der Bezug dient.
9. Der Start-Knopf (`.primary`, `Start ⎵`, während der Runde `Stopp ⎵`, danach `Nochmal R`) und die Zielzeile mit dem Sternchen-Hinweis.

Bedienung:
- Leertaste startet und stoppt, R wiederholt nach einer Runde.
- In der Eingabe „Tasten“ ist die Leertaste kein Anschlag. R ist während einer Runde ein Anschlag wie jeder andere Buchstabe und wiederholt nur, solange keine Runde läuft.
- Wird die Seite angehalten (`onHold(true)`: Stimmgerät oder Aufnahme), bricht die Runde ab. Beim Verlassen der Seite bricht sie ebenfalls ab.
- Jeder Klick ruft `ping()` für die Übungszeit auf. `pauseTracking()` folgt beim Stopp, wie im Vibrato Coach.
- Die Runde endet über einen Timer, nicht über die Zeichenschleife, damit sie auch in einem Tab im Hintergrund endet: nach dem letzten Schlag plus einer Schlagdauer.

### Gespeichert

`TimingState`:
- `settings`: `{ input: "guitar" | "mouse" | "keys"; bpm: number; inARow: Record<string, boolean> }` als Wert (`kv`).
- `runs`: alle Runden als Zeilen im eigenen Speicher `runs`, mit Index `ts`, nur angehängt (Adapter wie `vibrato.attempts`). Eine Zeile sieht so aus:
  ```
  { ts, ex: "grund" | "p1" … "p5", bpm, input: "guitar" | "mouse" | "keys",
    offs: (number | null)[]   // ms, auf 0,1 gerundet, je Schlag ohne Einzählen
    ref: { mean, sd } | null  // Grundbeat: der gemessene Bezug (null bei zu wenigen Anschlägen); P: der benutzte Bezug
    ownRef: boolean           // P: der Bezug kam aus dieser Runde
    pass: boolean | null }    // Grundbeat: null
  ```
- Für den neuen Speicher steigt `DB_VERSION` in `src/shell/db.ts`.
- `normalize` prüft Feld für Feld. Eine Zeile ohne `ts`, `ex`, `bpm` oder `offs` wird verworfen.
- `growth` wird wie im Vibrato Coach berechnet.
- Eine abgebrochene Runde wird nicht gespeichert.

### Start-Kachel und Zusammenfassung

`summary`: „Weiter: P3 Zwei Takte Klick, vier Takte Pause“ für die erste nicht bestandene Stufe, sonst „Alle Stufen bestanden“. Die Start-Seite des Werkzeugs zeigt:
- die Karte „Grundbeat“ mit dem Bezug von heute je Eingabe (oder „Heute noch nicht gemessen“) und dem Link zur Seite,
- die Liste P1 bis P5 mit Stufe, Titel, Takten (etwa „2 Takte Klick · 4 Takte Pause · ×3“) und Fortschritt („bestanden bei 80 BPM“ mit dem Tempo der letzten bestandenen Runde, oder „1 von 3 in Folge“),
- die Übungszeit des Werkzeugs (`practiceView`).

### Shell: stille Leiste

Neu im `ToolCtx`: `quiet(on: boolean)`. Eine Seite ruft `quiet(true)` beim Start einer Runde und `quiet(false)` an ihrem Ende oder Abbruch.
- Solange es gilt, trägt die Werkzeugleiste `data-quiet`. Ein CSS-Balken deckt dann jede Zeitanzeige der Leiste (`.tb-value`) ab: ein volles Rechteck mit `border-radius: var(--radius-s)`, in `--text` (im hellen Design schwarz, im dunklen hell, damit er auf dem dunklen Grund nicht verschwindet). Auf dem Bildschirm bewegt sich dann nichts mehr.
- Die Zeit zählt im Hintergrund weiter. Nur die Anzeige ist verdeckt.
- Der Zustand gilt nur für die Seite. Wechselt die Route, setzt die Shell ihn zurück, wie bei `onHold`.
- Die Leiste weiß nichts vom Werkzeug. `quiet` ist allgemein und steht in `AGENTS.md` beim Werkzeugvertrag.
- Tests: in `bar.test.ts` oder `boot.test.ts`, dass `quiet(true)` das Attribut setzt, `quiet(false)` und ein Seitenwechsel es entfernen und die Zeit weiterzählt.

### Einbindung

- `src/entries/timing.ts`, `timing.html`, `TOOLS` in `vite.config.ts`, `TARGETS` in `scripts/build.mjs`, die Dateien in `scripts/file-check.mjs`, `PAGES` in `src/shell/license.test.ts`.
- Eintrag in `src/entries/toolkit.ts` nach dem Metronom (Farbe `--tool-5`).
- `src/shell/robustness.test.ts` bekommt das Werkzeug.
- `AGENTS.md`: eine Zeile in der Tabelle und die Build-Liste. `README.md`: das Werkzeug in der Liste.
- Ein Logo im Stil der anderen Werkzeuge: Strich-Icon, 24er-Raster, `currentColor`, zum Beispiel ein Taktstrich mit einem Punkt kurz davor.
- Alle Texte stehen in `src/tools/timing/ui/i18n.ts`, auf Deutsch und Englisch. Der Werkzeugname ist in beiden Sprachen „Inlay Timing Coach“.
- Das eigene Stylesheet `src/tools/timing/styles.css` gilt nur unter `[data-tool="timing"]`. Ein Test in `styles-scope.test.ts` prüft das wie bei den anderen Werkzeugen.

## Was der Bauende selbst entscheidet

- Wie die reinen Teile auf Dateien verteilt werden. Vorschlag: `core/plan.ts` (Takte → Schläge), `core/score.ts` (Zuordnung, Grundbeat, P), `core/strokes.ts` (Anschläge aus Frames), `ui/…` für die Seiten.
- Die genauen Abstände und das SVG-Zeichnen des Rasters. Vorlage ist `.superpowers/prototypes/timing/main.ts`, Funktionen `raster` und `ruler`.
- Das Logo.

## Meine Entscheidungen (zum Prüfen)

- Die Stufen P1 bis P5 mit ihren Takten und Wiederholungen stammen aus meinem Konzept. Der Nutzer hat sie nicht einzeln bestätigt.
- Die Mindestzahl von 24 Anschlägen für einen Bezug, ±15 BPM und „heute“ als Gültigkeit, und ein Bezug je Eingabe.
- Vorgabe ist die Eingabe „Maus“. Maus und Tasten sind zwei getrennte Eingaben mit eigenem Bezug.
- Die Zuordnung in der Pause folgt dem Spieler (erwartete Stelle statt stummem Klick).
- Ersatzbezug ohne den ersten Takt nach jeder Pause.
- Der Balken über der Zeit hat die Farbe `--text` statt Schwarz, damit er auch im dunklen Design sichtbar deckt. Er deckt die ganze Zeitanzeige ab, nicht nur die Sekunden, weil die Anzeige ein einziges Element ist.
- Die Eingabezeile der Gitarre ist während einer Runde ausgeblendet.
- Mit Mikrofon gibt es nur einen Hinweis auf Kopfhörer, kein Ausblenden des Klicks.
- Ohne gemessene Verzögerung rechnet die Seite mit 0 und zeigt einen Hinweis.
- Ein gemeinsames Tempo für alle Seiten des Werkzeugs.
