# Inlay Notes: Täglicher Check – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Ein Modus „Täglicher Check“ in Inlay Notes fragt die Karten ab, die laut FSRS-7 gerade zu verblassen drohen.

**Aufbau:** Eine DOM-freie Datei berechnet den Gedächtnisstand einer Karte aus ihren gespeicherten Antworten. Eine zweite wählt daraus die Karten. Die vorhandene Sitzungsseite bekommt den Modus `check`, die Startseite eine Kachel.

**Technik:** TypeScript (strict), Vitest mit happy-dom, kein Framework, keine neue Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-12-13-notes-taeglicher-check-design.md`

## Umgesetzt am 2026-12-14, mit diesen Abweichungen

- **Der Check hat ein Ende** (Entscheidung des Nutzers nach dem ersten Ausprobieren): feste Liste statt endloser Sitzung, Fortschrittsanzeige, Abschluss. `checkPool`, `CHECK_AHEAD`, `recentGroups`, `byCap`/`recall` in `CheckCard` und `dueText` aus den Aufgaben 2 und 3 gibt es dadurch nicht mehr. Es gilt §5 der Spec.
- **Kachelraster:** Fünf Spalten passten bei keiner Breite. Ab 1000 px sind es drei, „Karten“ geht über zwei.
- **Kartentyp oder Eingabe gewechselt:** Es beginnt eine neue Liste, oder der Check endet, wenn es dafür nichts gibt.
- **Tab im Hintergrund:** Kachel und Check zählen die fälligen Karten neu, sobald der Tab wieder sichtbar wird.
- **Texte zur Obergrenze** nehmen die Tage aus `CAP_DAYS`.
- **Offen gelassen:** Eine Antwort mit Datum in der Zukunft (falsch gestellte Uhr) verschiebt die 30-Tage-Grenze dieser Karte entsprechend.

## Globale Vorgaben

- FSRS-7 mit den offiziellen Standardwerten; fällig unter **90 %** Abrufwahrscheinlichkeit oder **30 Tage** nach der letzten Antwort.
- Noten: falsch oder ≥ 2 × Zielzeit = Again (1); richtig und > Zielzeit = Hard (2); richtig und ≤ Zielzeit = Good (3). Easy wird nicht vergeben.
- Jede Antwort zählt, mit der echten Zeit seit der vorigen. Gitarrenzeiten laufen über `effectiveMs()`, Zielzeiten über `targetFor()`.
- Speicherformat und `DB_VERSION` bleiben unverändert. Keine neue Abhängigkeit in `package.json`.
- Auswahl und Freischaltung in „Karten“ und „Schwachstellen“ bleiben unverändert.
- Jeder sichtbare Text in `de` und `en`. Code und Kommentare auf Englisch, Kommentare einzeilig und nur für das Warum.
- Vitest aus einem Pfad mit großem Laufwerksbuchstaben starten: `cd C:/dev/git/inlay-sessions`.
- Dieselbe Karte kommt nie direkt zweimal hintereinander, solange es im Check eine andere gibt.
- **Nicht committen und nicht pushen**, solange der Nutzer es nicht beauftragt (AGENTS.md). Jede Aufgabe endet stattdessen mit grüner Gesamtsuite.

## Review Focus

1. Antwort nach mehr als 60 s (wird nicht gespeichert): Die Karte bleibt fällig, und die Ergebniszeile behauptet keinen neuen Erinnerungswert. → Aufgabe 3
2. Eingabe „Gitarre“, aber nur Tastatur-Kartentypen gewählt: Kachel und Seite zählen dieselben Karten. → Aufgaben 2 und 4
3. Tab bleibt über Nacht offen: Die Zahl der fälligen Karten stimmt beim Start der Sitzung. → Aufgabe 3
4. Falsch gehörte Gitarrenantwort wird per Klick korrigiert: „wieder in …“ ändert sich sofort. → Aufgabe 3
5. Jahrelanger Verlauf mit Zehntausenden Antworten: Die nächste Frage kommt ohne spürbare Pause. → Aufgabe 1 (Zwischenspeicher)

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/tools/notes/core/memory.ts` + `.test.ts` (neu) | FSRS-7: Note, Gedächtnisstand, Abrufwahrscheinlichkeit, Fälligkeit |
| `src/tools/notes/core/check.ts` + `.test.ts` (neu) | welche Karten der Check fragt |
| `src/tools/notes/core/store.ts` | `askedKinds()` (aus `session.ts` herausgezogen) |
| `src/tools/notes/core/select.ts` | `Selector.recentGroups()` |
| `src/tools/notes/ui/session.ts`, `ui/check.test.ts` (neu) | Modus `check` |
| `src/tools/notes/ui/heat.ts` | `dueText()`, Zeile im Popup |
| `src/tools/notes/ui/home.ts`, `tool.ts`, `core/tools.ts`, `styles.css`, `src/shared/styles.css` | Route, Übungsbereich, Kachel |
| `src/tools/notes/ui/i18n.ts` | Texte |
| alle fünf HTML-Seiten, `src/shell/license.test.ts` | Lizenzhinweis für `ts-fsrs` |
| `README.md`, `AGENTS.md` | Dokumentation |

---

### Aufgabe 1: Gedächtnismodell

**Files:** Create `src/tools/notes/core/memory.ts`, `src/tools/notes/core/memory.test.ts`; Modify `src/shell/license.test.ts` und alle fünf HTML-Seiten (`index`, `notes`, `vibrato`, `bends`, `metronome`)

**Interfaces:**
- Consumes: `Attempt`, `CardStats`, `effectiveMs` aus `core/stats.ts`
- Produces:
  ```ts
  export type Grade = 1 | 2 | 3;
  export type Memory = { s: number; fast: number; d: number; last: number }; // long and short stability in days, difficulty, ts of the last answer
  export const RETENTION = 0.9;
  export const CAP_DAYS = 30;
  export function gradeOf(a: Attempt, targetMs: number): Grade;
  export function nextMemory(m: Memory | null, grade: Grade, ts: number): Memory;
  export function memoryOf(s: CardStats | undefined, targetMs: number): Memory | null; // null: never answered
  export function recallAt(m: Memory, now: number): number; // 0..1
  export function dueAt(m: Memory): number; // ts
  ```

- [ ] **Schritt 1: Referenzwerte erzeugen.** In einem leeren Ordner **außerhalb** des Repos `npm init -y && npm i ts-fsrs@6.0.1 --ignore-scripts`, dann dieses Skript als `ref.mjs` ausführen. Die Ausgabe wird als Konstante `REF` in den Test übernommen, mit der Quelle im Kommentar. **Lässt sich das Skript nicht ausführen: anhalten und melden.** `REF` darf nie aus der eigenen `memory.ts` stammen, sonst prüft der Test nichts.

  Gegenprobe aus der Planprüfung (unabhängige Nachrechnung, nicht aus `ts-fsrs`), jeweils die letzte Zeile der Reihe, `s` / `fast` / `d`: good 82.43057 / 1519.67236 / 3.40066; lapseThenMinutes 2.94416 / 166.49601 / 5.99222; mixed 6.65982 / 85.64667 / 9.25729; sameMoment 3.92341 / 3.13768 / 3.46504. Weicht `ts-fsrs` davon ab: ebenfalls anhalten.

  ```js
  import { FSRS7Algorithm, FSRS7_DEFAULT_WEIGHTS, FSRS7_MODEL_BOUNDS } from "ts-fsrs/models/fsrs-7";
  const f = new FSRS7Algorithm([...FSRS7_DEFAULT_WEIGHTS], FSRS7_MODEL_BOUNDS);
  const H = { // [grade, days since the previous answer]
    good: [[3, 0], [3, 3], [3, 14], [3, 30], [3, 30]],
    lapseThenMinutes: [[1, 0], [3, 10 / 86400], [3, 0.1], [3, 1]],
    mixed: [[2, 0], [3, 0.5], [1, 5], [2, 1], [3, 30]],
    sameMoment: [[3, 0], [3, 0], [3, 0]],
  };
  const out = {};
  for (const [name, h] of Object.entries(H)) {
    let m = null;
    out[name] = h.map(([g, t]) => {
      m = f.next_state(m, t, g);
      return { g, t, s: m.stability, fast: m.stabilityFast, d: m.difficulty, r1: f.curve(1, m).retrievability, r10: f.curve(10, m).retrievability };
    });
  }
  console.log(JSON.stringify(out, null, 1));
  ```

- [ ] **Schritt 2: Tests schreiben** (schlagen fehl, weil die Datei fehlt):
  - `matches ts-fsrs 6.0.1`: jede Reihe aus `REF` mit `nextMemory` nachspielen; `s`, `fast`, `d` sowie `recallAt` nach 1 und 10 Tagen mit `toBeCloseTo(…, 5)`.
  - `first answers start from the official values`: Good → `s` 3.9221 und `fast` 3.13768; Again → `s` 0.1104 und `d` 6.1686.
  - `grades by time` bei Zielzeit 3000: 3000 ms → 3, 3001 → 2, 5999 → 2, 6000 → 1, 7000 → 1, falsch nach 500 ms → 1.
  - `reads guitar times against the guitar target`: nach `setGuitarScale({ name2pos: 3000, guitar: 5000 })` gibt eine Gitarrenantwort mit 5000 ms die Note 3, mit 10000 ms die Note 1. Danach die Skala auf 1 zurücksetzen.
  - `is due when recall falls under 90 %`: nach einem ersten Good ist `recallAt(m, dueAt(m))` gleich 0.9 (`toBeCloseTo(0.9, 6)`).
  - `is due after 30 days at the latest`: nach Good mit den Abständen 3, 14, 30 Tage ist `dueAt(m) - m.last` gleich `30 * 86_400_000`.
  - `a clock set back counts as no time`: `nextMemory(m, 3, m.last - 5000)` gleicht in `s`, `fast`, `d` dem Ergebnis bei `m.last`.
  - `never answered has no memory`: `memoryOf(undefined, 3000)` und leere `attempts` → `null`.
  - `keeps the result until answers, target or guitar scale change`: zwei Aufrufe geben dasselbe Objekt (`toBe`); andere Zielzeit oder andere `setGuitarScale` berechnet neu.

- [ ] **Schritt 3:** `npx vitest run src/tools/notes/core/memory.test.ts` → FAIL (Modul fehlt).

- [ ] **Schritt 4: `memory.ts` schreiben.** Die Formeln stehen im Original in `ts-fsrs@6.0.1/dist/models/fsrs-7.mjs` (`prepare_fast`, `prepare_curve`, `compute_curve`, `next_stability`, `next_state`). Übernommen wird nur, was die Noten 1–3 brauchen. Festgelegt ist:
  - Gewichte `w0…w33`: `0.1104, 2.2395, 3.9221, 11.7841, 6.1686, 0.6457, 3.6807, 1.9795, 0, 1.3826, 0.7024, 0.5999, 0.8146, 0.6398, 1, 1.3207, 0.6707, 3.8668, 0.4416, 0.0934, 1.8631, 0.6162, 1.0869, 0.1567, 0.0801, 0.2421, 0.9464, 0.1433, 0.7145, 0, 0.5667, 0.3734, 0.5333, 0.3048`
  - Grenzen: Stabilitäten 1e-4 … 36500, Schwierigkeit 1 … 10.
  - Die Kurve enthält den Randfaktor des Originals: `… * 0.99998 + 1e-5`.
  - Wie im Original werden `s`, `fast` und `d` nach jedem Schritt auf 8 Nachkommastellen gerundet. Die Schwierigkeit strebt zum ungeklammerten Startwert von Easy (Note 4), auch wenn Easy nie vergeben wird.
  - Vergangene Tage: `Math.max(0, ts - m.last) / 86_400_000`, ohne Kalendertage. `last` ist immer der `ts` der neuen Antwort, auch bei zurückgestellter Uhr.
  - Erste Zeile: Herkunft der Formeln und Gewichte (`ts-fsrs 6.0.1, MIT, notice in the HTML pages`).
  - `dueAt`: liegt die Abrufwahrscheinlichkeit nach 30 Tagen noch bei mindestens 0.9, gilt die Obergrenze; sonst Bisektion zwischen 0 und 30 Tagen mit 50 Schritten (die Kurve fällt monoton).
  - `memoryOf` merkt sich das Ergebnis in einer `WeakMap` mit dem `attempts`-Array als Schlüssel, zusammen mit Zielzeit und Gitarrenskala (`effectiveMs` einer Gitarrenantwort mit 1 ms). Das geht, weil `recordAttempt` und `correctLast` immer ein neues Array anlegen.

- [ ] **Schritt 5: Lizenzhinweis.** Zuerst `license.test.ts` um `/ts-fsrs \d+\.\d+\.\d+, MIT License, Copyright/` für alle Seiten erweitern, dann im Kommentar jeder HTML-Seite nach `fft.js` ergänzen: `ts-fsrs 6.0.1, MIT License, Copyright (c) 2026 Open Spaced Repetition (https://github.com/open-spaced-repetition/ts-fsrs)`.

- [ ] **Schritt 6:** `npx vitest run src/tools/notes/core/memory.test.ts src/shell/license.test.ts` → PASS. Danach `npx tsc --noEmit -p .` ohne Fehler.

---

### Aufgabe 2: Kartenauswahl

**Files:** Create `src/tools/notes/core/check.ts`, `src/tools/notes/core/check.test.ts`; Modify `src/tools/notes/core/store.ts`, `src/tools/notes/core/select.ts`, `src/tools/notes/ui/session.ts:83-88`

**Interfaces:**
- Consumes: `memoryOf`, `recallAt`, `dueAt` (Aufgabe 1); `buildCards`, `targetFor`, `KEYBOARD_ONLY`; `unlockedIdsFor`, `getUnlocked`
- Produces:
  ```ts
  // store.ts
  export function askedKinds(s: Pick<Settings, "answerInput" | "cardTypes">): CardKind[];
  // check.ts
  export type CheckCard = { card: Card; recall: number; dueAt: number; byCap: boolean }; // byCap: due only because of CAP_DAYS, recall still >= RETENTION
  export const CHECK_AHEAD = 10;
  export function checkCards(inst: Instrument, st: AppState, now: number): CheckCard[]; // unlocked, chosen kinds, answered at least once; soonest due first
  export function dueCards(list: CheckCard[], now: number): CheckCard[];
  /** Due cards not asked just now; else the CHECK_AHEAD with the lowest recall not asked just now; else the whole list. */
  export function checkPool(list: CheckCard[], now: number, recent: ReadonlySet<string>): CheckCard[]; // recent: card groups
  // select.ts, class Selector: the groups of the last `gap` cards (empty for 0); next() uses it for its own lock
  recentGroups(gap: number): Set<string>;
  ```

- [ ] **Schritt 1: Tests schreiben.** Karten über `defaultState()`; frei sind am Anfang die Bünde 0 und 12 (z. B. `gtr6-std:pos2name:0:0`, `gtr6-std:pos2name:1:0`).
  - `skips cards never answered, locked cards and kinds not chosen`: je eine solche Karte mit Antworten bzw. ohne; nur die erlaubte bleibt.
  - `a card answered 31 days ago is due, one answered just now is not`.
  - `goes on with the ten most faded when nothing is due`: 12 Karten mit einem schnellen Good vor 1 bis 12 Stunden → `checkPool` liefert 10, die beiden zuletzt beantworteten fehlen.
  - `never offers a card asked just now while there is another`: eine fällige Karte, deren Gruppe in `recent` steht, und eine nicht fällige → `checkPool` liefert nur die zweite; gibt es nur die erste, liefert es diese.
  - `guitar counts only played kinds`: Eingabe Gitarre, Typ nur `pos2name`, Antworten nur auf `gtr6-std:name2pos:0:4` → `checkCards` liefert genau diese Karte.
  - `a zone is graded by its own target`: alle Positionen frei, Typ `zone`; eine Zone mit n Stellen, richtig in n × 3000 ms, hat dieselbe Erinnerung wie eine Einzelkarte, richtig in 3000 ms zur selben Zeit.
  - `marks cards due by the 30 days only`: Good mit den Abständen 3, 14, 30 Tage, letzte Antwort vor 31 Tagen → `byCap` ist `true`; ein einzelnes Good vor 40 Tagen → `false`.
  - `guitar asks only what can be played`: `askedKinds({ answerInput: "guitar", cardTypes: ["pos2name", "text2name"] })` → `["name2pos"]`; mit `"keyboard"` unverändert.
- [ ] **Schritt 2:** `npx vitest run src/tools/notes/core/check.test.ts` → FAIL.
- [ ] **Schritt 3: Umsetzen.** `askedKinds` übernimmt die Regel aus `kinds()` in `session.ts`; `kinds()` ruft sie nur noch auf.
- [ ] **Schritt 4:** Testlauf → PASS, danach `npm test` → alles grün (die Umstellung von `kinds()` ändert kein Verhalten).

---

### Aufgabe 3: Modus `check` auf der Sitzungsseite, Popup

**Files:** Modify `src/tools/notes/ui/session.ts`, `ui/heat.ts`, `ui/i18n.ts`, `ui/guitar-session.test.ts` (Typ von `mount` um `"check"` erweitern); Create `src/tools/notes/ui/check.test.ts`

**Interfaces:**
- Consumes: Aufgaben 1 und 2
- Produces: `sessionPage(mode: "learn" | "weak" | "check", deps?)`; `dueText(ms: number): string` in `heat.ts`

**Texte** (neuer Block `check` in `i18n.ts`):

| Schlüssel | de | en |
|---|---|---|
| `title` | Täglicher Check | Daily check |
| `left(n)` | Noch {n} fällig | {n} due |
| `done` | Alles Fällige ist durch. Weiter geht es mit den Karten, die am ehesten verblassen. | Everything due is done. Next come the cards most likely to fade. |
| `empty` | Hier kommen Karten wieder, die du schon beantwortet hast. Fang mit „Karten“ an. | Cards you have answered come back here. Start with “Cards”. |
| `recall(p)` | Erinnerung {p} % | Recall {p}% |
| `recallWas(p)` | Erinnerung war {p} % | Recall was {p}% |
| `byCap` | nach 30 Tagen aufgefrischt | refreshed after 30 days |
| `capDue` | 30 Tage nicht gefragt | not asked for 30 days |
| `nextUp` | Als Nächstes fällig | Due next |
| `now` | jetzt fällig | due now |
| `soon` | wieder in unter 1 Stunde | again in under 1 hour |
| `hours(n)` | wieder in {n} Stunden (1: „1 Stunde“) | again in {n} hours (1: “1 hour”) |
| `days(n)` | wieder in {n} Tagen (1: „1 Tag“) | again in {n} days (1: “1 day”) |

`dueText(ms)`: ≤ 0 → `now`; unter 1 h → `soon`; unter 24 h → gerundete Stunden; sonst gerundete Tage.

- [ ] **Schritt 1: Tests schreiben** (`check.test.ts`, Aufbau wie `mount()` in `session.test.ts`, Kartentyp `pos2name`; Antworten mit `ts` relativ zu `Date.now()`):
  - `asks the due card first`: E (`…:0:0`) vor 40 Tagen, A (`…:1:0`) vor einer Minute, beide richtig in 1000 ms. `[data-due]` zeigt „Noch 1 fällig“. Space, `e` → die E-Karte hat eine Antwort mehr, die A-Karte nicht.
  - `goes on after the due ones`: danach steht in `[data-due]` der Text `done`; Space stellt eine weitere Frage (`.names` sichtbar).
  - `says how well it was remembered and when it returns`: `[data-stats]` enthält „Erinnerung war“ und „wieder in“.
  - `a missed card does not come straight back`: zwei fällige Karten, die erste falsch beantwortet → die nächste Frage ist die andere. Zweiter Fall: eine fällige Karte, deren einzige Antwort eine Minute alt und falsch ist, und eine nicht fällige; nach erneut falscher Antwort fragt die Seite die andere.
  - `says when a card came because of the 30 days`: Verlauf mit `byCap` → `[data-stats]` enthält „nach 30 Tagen aufgefrischt“; bei einer verblassten Karte fehlt der Text.
  - `unlocks nothing`: alle 12 Startkarten mit je drei Antworten à 1000 ms vor 40 Tagen; nach einer richtigen Antwort hat `unlocked["gtr6-std"].pos2name` weiter 12 Einträge.
  - `points to Karten when nothing was answered yet`: die Bühne enthält den Text `empty` und einen Link auf `#/notes/karten`.
  - `an answer over 60 s changes nothing`: `performance.now` springt um 61 s; `[data-stats]` enthält kein „Erinnerung war“, `[data-due]` weiterhin „Noch 1 fällig“.
  - `counts anew when a session starts`: `vi.useFakeTimers()`, eine Karte vor 29,5 Tagen mit stabilem Verlauf (Good nach 3, 14, 30 Tagen); beim Öffnen nichts fällig, nach einem Tag und Space „Noch 1 fällig“.
  - In `guitar-session.test.ts`, `a corrected guitar answer updates the return date`: eine falsch gehörte `name2pos`-Antwort per Klick berichtigen; der „wieder in“-Text ändert sich.
  - In `guitar-session.test.ts`, der vorhandene Test `a played answer that was not recorded (over 60 s) cannot rewrite the previous attempt` ein zweites Mal mit `input: "guitar"` in der früheren Antwort. Er schlägt heute fehl: `recordAttempt` gibt bei zu langen Antworten den alten Stand zurück, deshalb ist `!!rec` wahr, und ein Klick überschreibt die frühere Antwort.
  - `popup shows recall and return`: `cardPopupHtml` einer beantworteten freien Karte enthält „Erinnerung“ und „wieder in“ oder „jetzt fällig“; bei einer gesperrten Karte **mit** Antworten nicht.
  - `dueText`: −1 → „jetzt fällig“, 30 min → „wieder in unter 1 Stunde“, 3 h → „wieder in 3 Stunden“, 14 Tage → „wieder in 14 Tagen“.
- [ ] **Schritt 2:** `npx vitest run src/tools/notes/ui/check.test.ts` → FAIL.
- [ ] **Schritt 3: `session.ts` erweitern:**
  - `pool()`: bei `check` die Karten aus `checkPool`, mit `selector.recentGroups(gap)`. Der Abstand `gap` für `recentGroups`, `report` und `revise` ist bei `check` `gapFor` über **alle** `checkCards`, nicht über die fälligen: Kurz vor Schluss wäre er sonst 0, und eine verfehlte Karte käme sofort wieder. Gewicht in `nextQuestion()` bei `check`: `Math.max(0.01, 1 - recall)`, sonst wie bisher `cardWeight`.
  - `answer()`: `const stored = rec !== stats(card.id)` vor dem Zuweisen. `lastViaGuitar` nutzt `stored` statt `!!rec` (behebt den Fehler oben in allen Modi).
  - `<p class="status" data-due>` unter der Überschrift, nur bei `check`: bei n > 0 fälligen `left(n)`, bei 0 fälligen `done`, ohne beantwortete Karten leer. Die Regel gilt immer, auch beim Öffnen. `renderStatus()` füllt es, `nextQuestion()` ruft `renderStatus()` bei `check` ebenfalls auf.
  - Ergebniszeile bei `check`: `recallWas` aus dem Stand vor der letzten Antwort (Verlauf ohne die letzte Antwort, ausgewertet zu deren `ts`), dann `dueText`. War die Karte nur wegen der 30 Tage fällig, steht `byCap` dazwischen. `recallWas` und `byCap` entfallen, wenn die Antwort nicht gespeichert wurde.
  - `renderEval()` bei `check`: Überschrift `nextUp`, die ersten 8 aus `checkCards` mit Position, Kartentyp, Erinnerung und `dueText` (bei `byCap` `capDue` statt „jetzt fällig“); darunter die Heatmap wie bisher.
  - Leere Auswahl bei `check`: `empty` statt `nothingFree`, darunter der Link mit dem vorhandenen Namen der Kachel „Karten“.
  - Überschrift der Seite nach Modus. Die Stellen mit `mode === "learn"` bleiben, damit schaltet `check` nichts frei.
- [ ] **Schritt 4: `heat.ts`:** `dueText()` und eine Popup-Zeile „Erinnerung … · wieder in …“ für freie, beantwortete Karten (auch Zonen und „Alle Stellen“).
- [ ] **Schritt 5:** Testlauf → PASS, danach `npm test` und `npx tsc --noEmit -p .` → grün.

---

### Aufgabe 4: Route, Kachel, Übungsbereich

**Files:** Modify `src/tools/notes/tool.ts`, `core/tools.ts`, `ui/home.ts`, `ui/i18n.ts`, `styles.css`, `src/shared/styles.css:143-145`, `src/shared/styles-scope.test.ts:37`; Test `tool.test.ts`, `ui/ui.test.ts`, `ui/home-pieces.test.ts`

**Interfaces:** Consumes `sessionPage("check")`, `checkCards`, `dueCards`

**Texte** (Schlüssel `home.tools.check`, `home.meta.check(n)`, `tracker.tools.check`, dort vor `other`): Bereich und Kachel „Täglicher Check“ / „Daily check“; Beschreibung „Was gerade zu verblassen droht, kommt rechtzeitig wieder“ / “What is about to fade comes back in time”; Kachelzeile „{n} fällig“ oder „Nichts fällig“ / “{n} due” oder “Nothing due”.

- [ ] **Schritt 1: Tests anpassen und ergänzen:**
  - `tool.test.ts`: Routen `["", "check", "drill", "fortschritt", "fortschritt/zeit", "karten", "weak"]`; `area("check")` ist `"check"`; der Bereichsname ist „Täglicher Check“, auf Englisch „Daily check“ (beide prüfen: `tsc` bemerkt einen fehlenden Schlüssel hier nicht).
  - `ui.test.ts`: Kacheln in der Reihenfolge karten, drill, weak, check, fortschritt; Tasten `1`–`5`; Taste 4 führt zu `#/notes/check`, Taste 5 zu `#/notes/fortschritt`.
  - `home-pieces.test.ts`: 5 statt 4 Stücke; ohne Antworten zeigt `.mode-check .tool-piece` „Nichts fällig“; mit einer 40 Tage alten Antwort „1 fällig“.
  - `home-pieces.test.ts`, `the tile counts what the page asks`: Eingabe Gitarre, Typ nur `pos2name`, eine 40 Tage alte Antwort **nur** auf `gtr6-std:name2pos:0:4` → „1 fällig“. Wer versehentlich die gewählten statt der gespielten Typen zählt, bekommt „Nichts fällig“.
- [ ] **Schritt 2:** `npx vitest run src/tools/notes` → genau diese Tests schlagen fehl.
- [ ] **Schritt 3: Umsetzen:**
  - `core/tools.ts`: `"check"` vor `"other"`; `tool.ts`: Route und `AREAS`.
  - `home.ts`: `check` vor `fortschritt` in `TOOL_ROUTES`; Symbol `<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3M7.5 12.5l2 2 3.5-3.5"/>`; Kachelzeile als `piece-text`; Kommentar „keys 1–4“ auf 1–5.
  - `styles.css` der Notes: `--tool-check: #8fbf8a`.
  - `src/shared/styles.css`: Klasse `.tools.five`. Ab 1000 px `1.35fr 1fr 1fr 1fr 0.85fr`; von 640 bis 999 px zwei Spalten, die erste Kachel über beide. `.tools.five` in die Liste `GENERAL` von `styles-scope.test.ts` aufnehmen.
- [ ] **Schritt 4:** `npm test` und `npx tsc --noEmit -p .` → grün.

---

### Aufgabe 5: Dokumentation und Prüfung im Browser

**Files:** Modify `README.md:9`, `AGENTS.md`

- [ ] **Schritt 1:** README: den täglichen Check im Satz zu Inlay Notes nennen. AGENTS.md, Abschnitt „Inlay Notes: domain notes“: ein Punkt zu `core/memory.ts` (FSRS-7 aus dem Verlauf berechnet, nie gespeichert; Noten aus der Zielzeit; 90 % oder 30 Tage; Gewichte nur zusammen mit neuen Referenzwerten ändern).
- [ ] **Schritt 2:** `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` → alle ohne Fehler.
- [ ] **Schritt 3: Sichtprüfung** von `dist/index.html` und `dist/notes.html`, hell und dunkel, bei 400, 800, 1000 und 1400 px Breite: Startseite von Notes, Check vor dem Start, nach einer Antwort, ohne Fälliges und leer. Wird bei 1000 px ein Kacheltitel umbrochen oder eine Kachelzeile abgeschnitten, beginnen die fünf Spalten erst ab 1200 px, und die zwei Spalten gelten dann bis 1199 px.
- [ ] **Schritt 4:** `git status` zeigt nur die Dateien dieses Plans. Ergebnis melden und fragen, ob committet werden soll.
