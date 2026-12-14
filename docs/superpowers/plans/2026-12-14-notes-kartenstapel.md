# Inlay Notes: Kartenstapel – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Karten, Schwachstellen und der tägliche Check zeigen die Frage als Karte, die vom Stapel kommt und nach der Antwort auf einen Stapel gelegt wird.

**Aufbau:** `core/piles.ts` entscheidet, auf welchen Stapel eine Karte gehört. `ui/card-table.ts` zeichnet Stapel und Karte und bewegt sie, ohne Modi oder Lernstand zu kennen. `ui/session.ts` verbindet beides.

**Technik:** TypeScript (strict), Web Animations API, Vitest mit happy-dom, keine neue Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-12-14-notes-kartenstapel-design.md`. Optische Vorlage: `.superpowers/prototypes/kartenstapel/` (Maße, Farben und Kurven von dort übernehmen; der Code ist Wegwerfware).

## Globale Vorgaben

- Tempo: `off` 0 ms, `fast` 170, `normal` 260, `calm` 420; Startwert `calm`. Weglegen dauert 1,15-mal so lange. Kurve `cubic-bezier(0.22, 1, 0.36, 1)`.
- Lesbar ist die Karte nach 35 % der Bewegung. Ab dann läuft die Zeit und hört die Gitarre zu. **Ausnahme `pos2name`:** Die Frage steht sofort auf dem Griffbrett, dort läuft die Zeit sofort.
- Antwort vor `shownAt`: gemessen wird ab Beginn der Bewegung, nie 0 ms (sonst wird die Sicherheit unendlich).
- `prefers-reduced-motion: reduce` schaltet jede Bewegung ab.
- Weggelegte Karten liegen immer verdeckt. Die Karte in der Mitte zählt in keinem Stapel mit.
- Auswahl, Freischaltung, FSRS und Speicherformat bleiben unverändert.
- Texte in `de` und `en`; Code und Kommentare auf Englisch, Kommentare einzeilig und nur für das Warum.
- CSS nur in `src/tools/notes/styles.css`, jede Regel mit `[data-tool="notes"]` und in einer Zeile, auch `@media`-Blöcke: `styles-scope.test.ts` liest zeilenweise. `.stage`, `.big` und `.sub` sind global und auch im Drill in Gebrauch; Größen nur unterhalb von `.card-table` ändern. `--pearl-img` immer mit Ersatzwert wie in `shared/styles.css:23`. In der Regel für weniger Bewegung bleibt `.autobar` an erster Stelle. Die Klasse `.back` ist schon vergeben (Zurück-Link), die Rückseite heißt `.rear`.
- `.big`, `.sub` und `[data-prompt]` bleiben als Haken in `[data-stage]` erhalten (Zuordnung in Aufgabe 2). Texte vor dem Start, in der Pause, am Ende und bei Fehlern wandern nach `[data-say]` unter dem Griffbrett.
- Vitest aus `C:/dev/git/inlay-sessions` starten. Branch `notes-card-stacks` auf `notes-daily-check`. **Kein Push.** Commits nur, wenn der Nutzer sie beauftragt.

## Review Focus

1. Schnelles Drücken von Space und Antworttasten: keine liegen gebliebenen fliegenden Karten, Anzahlen stimmen am Ende. → Aufgabe 2
2. Seite wird mitten in der Bewegung verlassen: kein Fehler, keine Reste im Dokument. → Aufgaben 2 und 3
3. Fenstergröße ändert sich während der Bewegung: Karte und Stapel stehen danach richtig. → Aufgabe 2 (Endlage kommt aus dem Layout, nicht aus der Bewegung)
4. Anschlag, bevor die Karte lesbar ist, zählt nicht als Antwort auf sie. → Aufgabe 3
5. Einstellungsfeld ist offen, während Auto-Weiter läuft: Das neue Tempo gilt ab der nächsten Karte, ohne Sprung. → Aufgabe 3

---

### Aufgabe 1: Einstellung und Zuordnung zu Stapeln

**Files:** Create `src/tools/notes/core/piles.ts`, `core/piles.test.ts`; Modify `core/store.ts`, `core/store.test.ts`, `core/testutil.ts`

**Interfaces – Produces:**
```ts
// store.ts
export const CARD_MOTION = { off: 0, fast: 170, normal: 260, calm: 420 } as const;
export type CardMotion = keyof typeof CARD_MOTION; // Settings.cardMotion, default "calm"
// piles.ts
export type PileId = "open" | "again" | "today" | "week" | "later" | "stock" | "loose" | "solid";
export const PILES: Record<"check" | "learn" | "weak", { left: PileId[]; right: PileId[] }>;
export function returnPile(ms: number): "today" | "week" | "later"; // rounded like whenText
export function checkPile(r: RunCard, st: AppState, now: number): PileId;
export const learnPile = (seated: boolean): PileId; // "solid" | "loose"
```

- [ ] **Tests** (erst rot):
  - `store.test.ts`: fehlender oder unbekannter Wert → `"calm"`; `"off"` überlebt `serialize` und `normalizeState`.
  - `PILES` je Modus genau wie in der Tabelle in §3 der Spec.
  - `returnPile agrees with the text on the card`: 23 h 29 min → `today`, 23 h 30 min → `week` („in 1 Tag“); 6 Tage 11 h → `week` („in 6 Tagen“), 6 Tage 12 h → `later` („in 7 Tagen“). Je Fall auch `whenText` prüfen.
  - `checkPile`: offen → `open`; verfehlt → `again`; gewusst → Ergebnis von `returnPile`.
- [ ] **Umsetzen.** In `notesApp(state, over)` steht `if (!over.state) state.settings.cardMotion = "off";`. Das wirkt auf den übergebenen Stand, denn alle Sitzungstests übergeben ihren eigenen. Grund als Kommentar: Sonst fielen Anschläge der Gitarren-Tests in die ersten 147 ms. `session-cards.test.ts` setzt `cardMotion` nach dem Aufruf.
- [ ] `npm test`, `npx tsc --noEmit -p .` → grün.

---

### Aufgabe 2: Der Kartentisch

**Files:** Create `src/tools/notes/ui/card-table.ts`, `ui/card-table.test.ts`; Modify `src/tools/notes/styles.css`

**Interfaces – Produces:**
```ts
export type Face = { kind?: string; prompt?: string; big: string; sub?: string; note?: string; mark?: "ok" | "bad" };
export type Pile = { id: PileId; name: string; cards: string[]; extra?: number }; // card ids; extra: locked cards, which have no id here
export const READABLE = 0.35;
export function createCardTable(host: HTMLElement, motionMs: () => number): {
  piles(left: Pile[], right: Pile[]): void;       // shows each pile without the card on the table and those still flying
  draw(id: string, face: Face, from: PileId): number; // ms until readable (0 without motion)
  face(face: Face): void;                         // the card on the table, changed in place
  react(ok: boolean): void;                       // pulse or shake
  put(to: PileId): void;                          // the card on the table flies off, face down
  clear(): void;                                  // the card on the table is gone, without motion
  deal(from: PileId, to: PileId): void;           // one unlocked card
  cover(covered: boolean): number;                // turned over in place; ms until readable again when uncovering
  settle(): void;                                 // ends a running draw or uncovering at once
  dispose(): void;
};
```
`draw`, `put`, `clear` und `cover` beenden zuerst eine laufende Bewegung der Karte auf dem Tisch. `put`, `face` und `cover` ohne Karte tun nichts.

**Was wo auf der Karte steht:**

| Kartentyp | Frage | beantwortet |
|---|---|---|
| `pos2name` | `kind` „Welcher Ton?“, `big` „?“ oder „♭ _“ | `big` Note |
| `text2name` | `prompt` „Saite 5 · Bund 3“ (Text unverändert, Umbruch nur per CSS), `big` „?“ oder „♭ _“, kleiner | `prompt` klein, `big` Note |
| `name2pos` | `kind` „Wo liegt er?“, `big` Schreibweise, `sub` „Saite 5“ | unverändert |
| `zone` | wie oben, `sub` „Bund 3–6“ | unverändert |
| `allnote` | wie oben, `sub` „Bund 0–12 · alle Stellen“ | unverändert |

`prompt` trägt `data-prompt`, `big` die Klasse `.big`, `sub` die Klasse `.sub`, `note` die Klasse `.card-note` (nicht `.sub`).

- [ ] **Tests** (erst rot). Ersatz für `Element.prototype.animate`: merkt sich Aufrufe, `finish()` löst `onfinish` **erst in der nächsten Aufgabe** aus, wie im Browser. `getBoundingClientRect` per `vi.spyOn` mit verschiedenen Lagen für Stapel und Mitte.
  - `shows name and count above each pile`: Reihenfolge Name, Anzahl, Stapel; leer → `.slot`; höchstens 5 Lagen bei 130 Karten.
  - `draw starts from its pile and says when the card is readable`: erste Lage der Bewegung entspricht dem Stapel; bei 420 ms `toBeCloseTo(147)`; bei 0 ms → 0 und kein `animate`.
  - `settle ends the draw`; ohne laufende Bewegung passiert nichts.
  - `a card counts on its pile once it has landed`, und `the same card drawn again does not dip the count`: Stapel mit nur dieser Karte, `put`, sofort `draw` derselben → Anzahl 0, nie negativ.
  - `a card that belongs to no pile any more lands without changing a count`.
  - `filed cards are face down`: Stapel enthalten keine `.front`.
  - `cover takes the question out of the document`: verdeckt fehlt der Text der Vorderseite in `textContent`; `cover(false)` bringt ihn zurück und nennt die Zeit bis lesbar.
  - `a quick run leaves nothing behind`: 20-mal `draw` und `put` ohne Warten, dann alle Bewegungen beenden → kein `.flying`, Anzahlen stimmen.
  - `dispose during a flight`: Kopien weg, ein spätes `onfinish` ändert nichts mehr und wirft nicht.
  - `reduced motion`: `matchMedia` liefert `matches: true` → kein `animate`.
  - `flying cards are hidden from screen readers`: `aria-hidden="true"`.
- [ ] **Umsetzen.** Die Karte steht immer an ihrer Endlage im Layout. Bewegt wird nur per `transform` relativ dazu, damit eine Größenänderung nichts verschiebt. Fliegende Kopien sind `position: absolute` in Koordinaten von `host` (`fixed` verrutscht, sobald ein Elternteil `perspective` hat, und scrollt nicht mit). Bewegungen mit `finish()` beenden, nicht mit `cancel()`.
- [ ] **CSS** mit den Maßen aus dem Prototyp: Karte 112 × 152 px, Stapel 72 × 98 px; unter 760 px 92 × 124 und 48 × 66 mit den Stapeln über der Karte. Die Mitte behält ihre Höhe auch ohne Karte. Rückseite Graphit mit zwei Perlmutt-Punkten. Vorderseite aus den Tokens, damit auch „System“ dunkel stimmt.
- [ ] `npm test`, `tsc` → grün.

---

### Aufgabe 3: Einbau in die Sitzung

**Files:** Modify `src/tools/notes/ui/session.ts`, `ui/i18n.ts`, `styles.css`; Tests `ui/check.test.ts`, `guitar-session.test.ts`, `alle-stellen.test.ts`, `auto-next.test.ts`, `header.test.ts`; Create `ui/session-cards.test.ts`

**Interfaces – Consumes:** Aufgaben 1 und 2

**Texte** (Block `piles`): Offen/To do · Noch einmal/Again · Heute wieder/Back today · Diese Woche/This week · Später/Later · Gesperrt/Locked · Sitzt noch nicht/Not solid yet · Sitzt/Solid. Karte: „Welcher Ton?“/“Which note?”, „Wo liegt er?“/“Where is it?”, „sitzt“/“solid”, „noch nicht“/“not yet”, „noch einmal“/“again”, „nicht gewertet“/“not counted”; „zu langsam“ gibt es schon als `check.tooSlow`. Einstellung: „Kartentempo“/“Card speed” mit aus/off, zügig/fast, normal/normal, ruhig/calm.

**Was auf den Stapeln liegt:**

| | vor dem Start, nach Esc | während einer Sitzung |
|---|---|---|
| check | `open`: was jetzt fällig ist, sonst leer | Karten des Durchgangs nach `checkPile`; nach dem Ende ebenso |
| learn | freie Karten der gefragten Typen nach `learnPile`, `stock`: gesperrte derselben Typen | gleich |
| weak | `pool()`, also die jetzt schwächsten, nach `learnPile` | gleich, nach jeder Antwort neu |

**Übergänge:**

| Anlass | Aufrufe |
|---|---|
| beantwortet, weiter | `put(Stapel)`, `draw` |
| Antwort über 60 s, weiter | `put` auf den Stapel, von dem sie kam, `draw` |
| letzte Karte des Checks | `put`, Text in `[data-say]` |
| Kartentyp oder Eingabe gewechselt | war sie beantwortet und gehört im Check noch zur Liste: `put`, sonst `clear`; dann `draw` oder Text |
| Pause mit offener Frage / Fortsetzen | `cover(true)` / `shownAt = jetzt + cover(false)` |
| Pause nach einer Antwort | `put`; Fortsetzen zieht eine neue Karte |
| Esc | `clear`, Stapel wie vor dem Start |
| freigeschaltet, auch nach einer Korrektur | ein `deal("stock", "loose")` je Ereignis, egal wie viele Karten es sind |
| Zielzeit geändert | nur `piles` |

**Rand und Zeile:** `mark` ist `ok` bei richtig und `bad` bei falsch; im Check ist richtig, aber zu langsam `bad`; nicht gewertet hat keinen. Zeile: im Check `whenText`, „noch einmal“ oder „zu langsam“; sonst „sitzt“ oder „noch nicht“ nach dem Stapel.

- [ ] **Vorhandene Tests anpassen:** Texte vor dem Start, in der Pause, am Ende und bei Fehlern in `[data-say]` statt `[data-stage]` suchen (`alle-stellen` 119/121, `auto-next` 112–135, `check` Helfer `stage()` und die Links, `guitar-session` 280–289, 507, 587, `header` 79). Prüfungen auf `.check-track` durch die Anzahlen der Stapel ersetzen. Keine Aussage darf dabei wegfallen.
- [ ] **Neue Tests** (erst rot), `session-cards.test.ts` mit `cardMotion = "calm"`, dem `animate`-Ersatz aus Aufgabe 2 und `performance.now` ab 0:
  - `name → position: the clock starts when the card is readable`: Antwort 1000 ms nach Space → gespeichert 853 ms.
  - `position → name: the clock starts at once`: Antwort nach 1000 ms → gespeichert 1000 ms, bei jedem Tempo.
  - `an answer during the move ends it and is timed from its start`: nach 50 ms → gespeichert 50 ms, Sicherheit endlich.
  - `a missed card goes to Noch einmal, a known one to its return pile` (Check).
  - `Karten: a card that sits goes to Sitzt; an unlock deals one from Gesperrt`.
  - `Karten: wrong on a very sure card is red and says sitzt; right on a new one is green and says noch nicht`.
  - `Schwachstellen has no Gesperrt, and its piles always hold the weakest cards now`.
  - `right but too slow is red in the check and says so`; das Häkchen in `[data-stats]` bleibt.
  - `an answer over 60 s has no colour and goes back`.
  - `pause covers the question, resume turns it back and starts the clock anew`: mit einer `name2pos`-Karte; in der Pause fehlt die Note in `[data-stage]`, „Pausiert“ steht in `[data-say]`.
  - `P and Esc during the move`: kein Fehler, kein `.flying`.
  - `another card type mid-question`: offene Karte ohne Flug weg, neue gezogen; auch wenn die alte nicht mehr in der Liste des Checks steht.
  - `a lower target recounts the piles without motion`.
  - `the last card of the check again and again`: eine Karte, dreimal falsch → Anzahlen nie negativ, danach „Geschafft“.
  - `the accidental typed so far shows on the card`: `-` → „♭ _“, ohne neue Bewegung.
  - `auto-next waits its time, then moves`.
  - `leaving the page during a move`: `cleanup()` wirft nicht, kein `.flying` im Dokument.
  - `the speed is a switch, kept, and used from the next card on`: Klick auf „aus“ → gespeichert, nächstes Ziehen ohne `animate`; danach wird eine Antworttaste als Antwort gewertet.
  - `the idle text is not redrawn when it stays the same`: Der fokussierte Knopf behält den Fokus über `visibilitychange`.
  - `guitar-session.test.ts`: zweite Frage (Eingang warm), `performance.now` folgt der Uhr des Tests; ein Anschlag 50 ms nach der Frage gibt keine Antwort, einer nach 200 ms schon. Eine Korrektur ändert Rand und Zeile, bevor die Karte weggelegt wird.
- [ ] **Umsetzen** nach den drei Tabellen. Dazu:
  - `[data-say]` steht zwischen Griffbrett und Notentasten. Gleichen Text nicht neu zeichnen.
  - `gi.arm(shownAt, …)` bekommt denselben Wert wie die Zeitmessung; an der Gitarren-Erkennung ändert sich nichts.
  - Das Tempo ist ein Umschalter `.inseg` mit vier Knöpfen im Einstellungsfeld, kein `<select>`: Ein fokussiertes `<select>` fängt Notentasten ab und würde sich durch „a“ selbst verstellen.
  - Der Balken `.check-track` und seine CSS-Regeln entfallen; „Noch 4 von 8“ und „1 kommt noch einmal“ bleiben.
- [ ] `npm test`, `tsc` → grün.

---

### Aufgabe 4: Abschluss

- [ ] AGENTS.md: je ein Satz zu `card-table.ts` (kennt keine Modi; Endlage aus dem Layout), zum Zeitstart (Ausnahme `pos2name`) und zur Regel „`notesApp()` übt ohne Bewegung“. README braucht nichts.
- [ ] `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` → ohne Fehler.
- [ ] Sichtprüfung in Edge: alle drei Modi, hell und dunkel, 400, 800, 1000 und 1400 px; Zone, „Alle Stellen“ und Text-Karte; mitten in der Bewegung, Pause, Ende, Fenstergröße während der Bewegung ändern, 100 Karten am Stück. Das Griffbrett liegt ab 760 px höchstens 80 px tiefer als vorher und springt weder beim Start noch am Ende.
- [ ] Unabhängiges Review, Befunde beheben, melden und nach dem Commit fragen.
