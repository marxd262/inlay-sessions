# Inlay Timing Coach (Grundbeat und Reihe P): Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein neues Werkzeug `timing` mit Grundbeat (Spiegel und Bezug) und den Pausen-Übungen P1 bis P5, spielbar mit Gitarre, Maus oder Tasten.

**Architecture:** Reine Logik ohne DOM in `src/tools/timing/core/`:
- `plan.ts`: Übungen werden zu Schlägen.
- `score.ts`: Zuordnung der Anschläge, Grundbeat, P, Bezug.
- `strokes.ts`: Anschläge aus Frames oder Maus und Tasten.

Die Seiten in `ui/` zeichnen Raster und Lineal als SVG-Strings (`ui/draw.ts`) und spielen den Klick mit `playClicks`. Die Shell bekommt ein allgemeines `quiet(on)` im `ToolCtx`, das die Zeitanzeigen der Werkzeugleiste abdeckt.

**Tech Stack:** TypeScript strict, Vite, Vitest mit happy-dom, kein Framework.

**Spec:** `docs/superpowers/specs/2026-12-15-timing-coach-design.md`. Vorlage für Raster und Lineal: `.superpowers/prototypes/timing/main.ts`, Funktionen `raster`, `ruler`, `analyze`.

## Global Constraints

- Alles muss über `file://` laufen: keine ES-Module-Worker, kein `fetch` auf lokale Dateien.
- Die Shell importiert kein Werkzeug, und kein Werkzeug importiert ein anderes (`src/shell/boundary.test.ts`). Was zwei Werkzeuge brauchen, kommt nach `src/shared/`.
- Jeder sichtbare Text steht in `src/tools/timing/ui/i18n.ts` (de und en, `en` gegen `de` typisiert). Der Name „Inlay Timing Coach“ ist in beiden Sprachen gleich.
- CSS nur mit den Tokens aus `src/shared/styles.css`. Jede Regel in `src/tools/timing/styles.css` beginnt mit `[data-tool="timing"]`. Keine Verläufe, kein Leuchten, kein Emoji, keine Großbuchstaben-Labels.
- Kommentare auf Englisch, eine Zeile, nur das Warum.
- Tests zuerst. Vitest läuft von `C:/dev/...` (großer Laufwerksbuchstabe).
- Grenze für den Wiedereinstieg: `30` ms, Quelle `"UNVERIFIED: prototype value, to be set with the user's own guitar data"`.
- Bezug: dieselbe Eingabe, heute (lokales Datum), Tempo höchstens ±15 BPM entfernt. Er entsteht erst ab 24 von 32 erkannten Anschlägen.
- Tempo 40 bis 160 BPM, Vorgabe 80, Stepper-Schritte 1 und 5.
- Neue Zeilen-Speicher brauchen ein höheres `DB_VERSION` in `src/shell/db.ts`.
- Nicht committen oder pushen, solange der Nutzer nicht darum bittet. Die Commit-Schritte unten gelten erst, wenn er die Umsetzung mit Commits freigegeben hat.

## Review Focus

1. **Lange Pause mit großer Drift** (P5, 160 BPM, der Spieler läuft mehr als ½ Schlag davon): Jeder Anschlag gehört zu seinem Schlag, und der Wiedereinstieg zeigt die wahre Abweichung. Test in Task 3.
2. **Doppelte Anschläge** (eine nachklingende Saite oder ein zweiter Klick im selben Fenster): Der nächste zählt, der andere wird ignoriert und belegt keinen Nachbarschlag. Test in Task 3.
3. **Abbruch mitten in der Runde** (Seite verlassen, Stimmgerät oder Aufnahme, Leertaste): Es wird keine Runde gespeichert, `quiet(false)` wird gerufen, kein Timer läuft weiter. Test in Task 7.
4. **Klicks auf Bedienelemente während einer Runde mit Maus** und die Leertaste mit Tasten: Sie zählen nicht als Anschlag. Test in Task 6.
5. **Beschädigte gespeicherte Zeilen** (`offs` mit Texten, fehlendes `ts`, unbekannte Eingabe): `normalize` verwirft oder bereinigt sie, ohne abzustürzen. Test in Task 4.

---

### Task 1: Gemeinsame Bausteine nach shared

**Files:**
- Create: `src/shared/clicks/clock.ts` (Inhalt von `src/tools/notes/drill/beat-clock.ts`)
- Delete: `src/tools/notes/drill/beat-clock.ts`
- Modify: `src/tools/notes/ui/drill.ts:15`, `src/tools/notes/drill/beat-judge.test.ts:3` (beide importieren dann `../../../shared/clicks/clock`)
- Modify: `src/shared/measure/timing.ts` (Regel herausziehen)
- Test: `src/shared/measure/timing.test.ts` (vorhanden oder neu)

**Interfaces:**
- Produces: `ctxToPerfMs(ctx, ctxTime, nowPerf?)` aus `src/shared/clicks/clock.ts`, unverändert.
- Produces: `isOnset(prevRmsS: number, rmsS: number, thr: number): boolean` aus `src/shared/measure/timing.ts`. `onsets()` benutzt sie.

- [ ] **Step 1: Failing test** in `timing.test.ts`:
  ```ts
  it("an onset is a rise over the threshold or a jump by repluckDb while sounding", () => {
    expect(isOnset(0.001, 0.02, 0.01)).toBe(true);
    expect(isOnset(0.02, 0.03, 0.01)).toBe(false);
    expect(isOnset(0.02, 0.02 * 10 ** (P.repluckDb.value / 20), 0.01)).toBe(true);
    expect(isOnset(0.02, 0, 0.01)).toBe(false);
  });
  ```
- [ ] **Step 2:** `npx vitest run src/shared/measure/timing.test.ts`. Erwartet: FAIL („isOnset is not exported“).
- [ ] **Step 3:** `isOnset` exportieren, `onsets()` darauf umstellen. `beat-clock.ts` nach `src/shared/clicks/clock.ts` verschieben (mit `git mv`) und die zwei Importe anpassen.
- [ ] **Step 4:** `npx vitest run src/shared/measure src/tools/notes/drill src/shell/boundary.test.ts` und `npx tsc --noEmit -p .`. Erwartet: alles grün.
- [ ] **Step 5: Commit** `refactor: onset rule and the beat clock move to shared for the timing coach`.

### Task 2: Shell: stille Leiste (`quiet`)

**Files:**
- Modify: `src/shell/types.ts` (`ToolCtx`), `src/shell/tracker.ts` (Rückgabe-Objekt), `src/shell/boot.ts:146-200`, `src/shared/styles.css` (bei den `.tool-bar`-Regeln), `AGENTS.md` (Abschnitt „Adding a tool“, Punkt „Pages get a ToolCtx“)
- Test: `src/shell/boot.test.ts`

**Interfaces:**
- Produces: `ToolCtx.quiet?(on: boolean): void`, optional, weil nur stille Seiten es brauchen und die bestehenden Testkontexte unverändert bleiben. Kommentar: „Cover the bar's running times while a page measures timing: a ticking second is a beat.“
- Produces: `tracker.quiet(on: boolean)` setzt oder entfernt `data-quiet` am Element der Leiste.

Ablauf in `boot.ts`:
- `let quiet = false`.
- `ctx(tool).quiet = (on) => { quiet = on; tracker.quiet(on); }`.
- `render()` setzt `quiet = false` und ruft `tracker.quiet(false)`, beim Seitenwechsel neben `hold = undefined`.
- `onLocale()` ruft nach `mountBar()` `tracker.quiet(quiet)`, denn eine neu gebaute Leiste behält den Zustand.

CSS:
```css
.tool-bar[data-quiet] :is(.tb-value, .tb-big) { color: transparent; background: var(--text); border-radius: var(--radius-s); }
```

- [ ] **Step 1: Failing tests** in `boot.test.ts` mit dem dortigen Testwerkzeug:
  - `"quiet covers the bar's times until the page says otherwise"`: Eine Testseite ruft `ctx.quiet!(true)`. Dann gilt `expect(document.querySelector(".tool-bar")!.hasAttribute("data-quiet")).toBe(true)`. Nach `ctx.quiet!(false)` ist es `false`.
  - `"leaving the page ends quiet"`: `quiet(true)`, dann `location.hash` auf eine andere Route und `hashchange`. Das Attribut fehlt danach.
  - `"a bar built anew (language switch) stays quiet"`: `quiet(true)`, Sprache wechseln (wie im vorhandenen Test zum Sprachwechsel). Das Attribut ist noch da.
- [ ] **Step 2:** `npx vitest run src/shell/boot.test.ts`. Erwartet: die drei neuen Tests schlagen fehl.
- [ ] **Step 3:** Umsetzen wie oben beschrieben. In `AGENTS.md` im Satz zu `ToolCtx` „`quiet(on)` (covers the bar's times while the page measures timing)“ ergänzen.
- [ ] **Step 4:** `npx vitest run src/shell` und `npx tsc --noEmit -p .`. Erwartet: grün.
- [ ] **Step 5: Commit** `feat(shell): a page can cover the bar's running times (quiet)`.

### Task 3: Übungen und Auswertung (rein)

**Files:**
- Create: `src/tools/timing/core/plan.ts`, `src/tools/timing/core/score.ts`
- Test: `src/tools/timing/core/plan.test.ts`, `src/tools/timing/core/score.test.ts`

**Interfaces (Produces):**
```ts
// plan.ts
export type ExId = "grund" | "p1" | "p2" | "p3" | "p4" | "p5";
export type Input = "guitar" | "mouse" | "keys";
export type Exercise = { id: ExId; step: string /* "" for grund, "P1" … */; title: { de: string; en: string }; click: number; rest: number; times: number };
export const EXERCISES: Record<ExId, Exercise>; // grund: click 8, rest 0, times 1; p1: 2/1×4; p2: 2/2×4; p3: 2/4×3; p4: 2/8×2; p5: 1/16×1
export const P_IDS: ExId[]; // ["p1" … "p5"]
export const TOL_MS = { value: 30, source: "UNVERIFIED: prototype value, to be set with the user's own guitar data" };
export const BPM = { min: 40, max: 160, default: 80 };
export type Beat = { i: number; bar: number; k: number; click: boolean; t: number /* ms */ };
export type Plan = { beats: Beat[]; countIn: Beat[]; spb: number /* ms */; bars: ("in" | "click" | "rest")[] };
/** One count-in bar, then (click × click bars, rest × rest bars) × times, then click bars again (none for grund). */
export function planOf(ex: Exercise, bpm: number, t0: number): Plan;

// score.ts
export type Ref = { mean: number; sd: number };
/** Strokes to beats, in order; pause beats and the first beat after a pause look around where the last found stroke lay. */
export function match(plan: Plan, strokes: number[]): (number | null)[]; // ms offsets per plan.beats
export type GrundResult = { offs: (number | null)[]; found: number; total: number; ref: Ref | null /* null under 24 of 32 */ };
export function scoreGrund(plan: Plan, strokes: number[]): GrundResult;
export type Pause = { beats: number[] /* indices */; reentry: number | null /* ms, minus ref */; slope: number | null /* ms per beat */ };
export type PResult = { offs: (number | null)[]; found: number; total: number; ref: Ref; ownRef: boolean; pauses: Pause[];
  tempo: number | null /* BPM */; lean: "rush" | "drag" | "hold" | null; worst: number | null; pass: boolean };
export function scoreP(plan: Plan, strokes: number[], ref: Ref | null): PResult;
export type RunLike = { ts: number; ex: string; bpm: number; input: Input; ref: Ref | null };
/** The newest grund run of today with this input and within ±15 BPM, or null. */
export function refFor(runs: RunLike[], input: Input, bpm: number, now: number): (Ref & { bpm: number }) | null;
export function passCount(runs: { pass: boolean | null }[], inARow: boolean): number; // like vibrato's, null never passes
```

Zuordnung (`match`), die Regel aus dem Spec:
- Die Schläge in Reihenfolge durchgehen.
- Ein Schlag mit Klick, der nicht direkt nach einer Pause kommt, sucht um `beat.t`.
- Ein Pausenschlag und der erste Schlag nach einer Pause suchen um `beat.t + letzte gefundene Abweichung` (0, solange keine gefunden ist).
- Das Fenster ist ±`spb/2`. Ein schon benutzter Anschlag ist tabu. Es gilt der nächste Anschlag, bei Gleichstand der frühere.

Ersatzbezug: Mittelwert und Standardabweichung der Schläge mit Klick ohne das Einzählen und ohne den ersten Takt nach jeder Pause.

Tempo:
- `slope` ist je Pause die Steigung der kleinsten Quadrate der gefundenen Pausen-Abweichungen über die Schlagnummer. Unter zwei gefundenen Schlägen ist sie `null`.
- `tempo = 60000 / (spb + mittlere slope)` über die Pausen mit `slope !== null`, sonst `null`.
- `lean`: `slope < -0.3` gibt „rush“, `> 0.3` gibt „drag“, sonst „hold“.

`worst` ist der betragsgrößte Wiedereinstieg. `pass` heißt: alle Wiedereinstiege nicht `null` und `|x| ≤ TOL_MS.value`.

- [ ] **Step 1: Failing tests**, `plan.test.ts`:
  - `"p3 is count-in, (2 click, 4 rest) × 3, then 2 click"`: `planOf(EXERCISES.p3, 80, 0)` hat 4 `countIn`-Schläge und 80 `beats`. `bars` ist `["in", "click", "click", "rest", "rest", "rest", "rest", …, "click", "click"]` (20 Einträge nach `"in"`). Es gilt `spb === 750` und `beats[0].t === 3000`.
  - `"grund is count-in and 8 click bars"`: 32 Schläge, alle mit `click: true`.
  - `"p5 ends with one click bar"`: Der letzte Takt ist `"click"`, und der Takt davor ist `"rest"`.
- [ ] **Step 2: Failing tests**, `score.test.ts` (Anschläge aus dem Plan erzeugen: `beat.t + off`):
  - `"every stroke on its beat gives its offset"`: alle −12, also `offs` überall −12.
  - `"a stroke outside half a beat of a click beat is no match"`: Abweichung 400 bei 80 BPM, also `null`.
  - `"two strokes in one window: the nearer counts, the other does not take the neighbour"`: Für Schlag 5 gibt es Anschläge bei +5 und +40, für Schlag 6 keinen. Dann ist `offs[5] === 5` und `offs[6] === null`.
  - `"in a long pause the match follows the player past half a beat"` (Review Focus 1): P5 bei 160 BPM (`spb` 375). In der Pause wächst die Abweichung um −3 ms je Schlag (64 Schläge, bis −192), der Wiedereinstieg liegt bei −195. Jeder Pausenschlag bekommt seinen eigenen Anschlag (`offs` gleich der erzeugten Abweichung, ±0,01), und `scoreP(...).pauses[0].reentry` ist ungefähr `-195 - ref.mean`.
  - `"grund: ref only from 24 of 32"`: 24 Anschläge geben `ref` ungleich `null`, 23 geben `null`.
  - `"p3 with a ref: re-entries, tempo, lean, pass"`: `ref {mean: -12, sd: 9}`. Die Pausen eilen −2 ms je Schlag, die Wiedereinstiege liegen bei −12−34. Erwartet: `reentry ≈ -34` dreimal, `pass === false`, `lean === "rush"`, `tempo ≈ 60000 / (750 - 2)` auf 0,05 genau, `worst ≈ -34`.
  - `"p3 without a ref: the click bars minus the first bar after each pause"`: Takte mit Klick bei −10, der erste Takt nach einer Pause bei −40. Erwartet: `ref.mean === -10`, `ownRef === true`.
  - `"a missing re-entry fails the round"`: kein Anschlag auf dem Wiedereinstieg, also `reentry === null` und `pass === false`.
  - `"refFor: today, same input, within 15 BPM, newest"`: Die Runden decken gestern, eine andere Eingabe, +16 BPM und zwei passende ab. Erwartet wird die neuere der passenden.
  - `"passCount counts in a row from the end, null never passes"`.
- [ ] **Step 3:** `npx vitest run src/tools/timing/core`. Erwartet: FAIL, die Module fehlen.
- [ ] **Step 4:** `plan.ts` und `score.ts` umsetzen.
- [ ] **Step 5:** `npx vitest run src/tools/timing/core`. Erwartet: PASS.
- [ ] **Step 6: Commit** `feat(timing): exercises and scoring of the Grundbeat and the pause series`.

### Task 4: Gespeicherter Zustand

**Files:**
- Create: `src/tools/timing/data.ts`
- Modify: `src/shell/db.ts` (`DB_VERSION` 2 → 3)
- Test: `src/tools/timing/data.test.ts`

**Interfaces:**
- Consumes: `ExId`, `Input`, `Ref` (Task 3).
- Produces:
  ```ts
  export type Run = { ts: number; ex: ExId; bpm: number; input: Input; offs: (number | null)[]; ref: Ref | null; ownRef: boolean; pass: boolean | null };
  export type TimingSettings = { input: Input; bpm: number; inARow: Record<string, boolean> };
  export type TimingState = { settings: TimingSettings; runs: Run[] };
  export const defaultState: () => TimingState; // input "mouse", bpm 80, inARow {}
  export function normalizeState(raw: unknown): TimingState | { error: string };
  export const timingData: ToolData<TimingState>; // like vibratoData: kv settings, rows in store "runs" (index "ts"), append only, growth
  ```

- [ ] **Step 1: Failing tests:**
  - `"defaults"`.
  - `"normalize keeps good runs field by field"`: `offs` wird auf 0,1 gerundet, `null` bleibt `null`.
  - `"normalize drops broken runs"` (Review Focus 5): ohne `ts`, mit unbekanntem `ex`, mit `offs` ohne Array. Diese Zeilen werden verworfen. Ein Text in `offs` wird `null`, eine unbekannte Eingabe in den Einstellungen wird zu `"mouse"`, ein Tempo außerhalb 40–160 wird zu 80.
  - `"the adapter writes only new runs"`: Muster aus `src/tools/vibrato/data.test.ts`.
- [ ] **Step 2:** `npx vitest run src/tools/timing/data.test.ts`. Erwartet: FAIL.
- [ ] **Step 3:** Nach dem Muster von `src/tools/vibrato/data.ts` umsetzen. `DB_VERSION = 3`.
- [ ] **Step 4:** `npx vitest run src/tools/timing src/shell/db.test.ts`. Erwartet: PASS.
- [ ] **Step 5: Commit** `feat(timing): stored settings and runs`.

### Task 5: Werkzeug, Startseite, Build

**Files:**
- Create:
  - `src/tools/timing/tool.ts`, `src/tools/timing/app.ts` (`App`/`Page` wie `src/tools/vibrato/app.ts`)
  - `src/tools/timing/ui/i18n.ts`, `src/tools/timing/ui/logo.ts`, `src/tools/timing/ui/home.ts`
  - `src/tools/timing/styles.css`
  - `src/entries/timing.ts`, `timing.html` (Kopie von `metronome.html` mit dem Titel „Inlay Timing Coach“ und `src/entries/timing.ts`)
- Modify:
  - `src/entries/toolkit.ts` (nach `metronomeTool`)
  - `vite.config.ts` (`TOOLS`), `scripts/build.mjs` (`TARGETS`, Kopfkommentar), `scripts/file-check.mjs` (Liste, Kopfkommentar)
  - `src/shell/license.test.ts` (`PAGES`), `src/shell/robustness.test.ts` (`tools`)
  - `src/shared/styles-scope.test.ts` (Scope-Test wie für das Metronom)
  - `src/shared/styles.css:655` (`[data-tool="timing"]` in die `.stage .big`-Regel)
- Test: `src/tools/timing/tool.test.ts`

**Interfaces:**
- Consumes: Task 3 und Task 4.
- Produces: `timingTool: Tool<TimingState>`:
  - `id` ist `"timing"`.
  - `routes`: `""` → `homePage`, `grundbeat` → `grundPage`, `uebung` → `exercisePage`. Die zwei letzten kommen aus Task 7; bis dahin gibt es in Task 5 Platzhalter-Seiten mit Titel.
  - `area`: `grundbeat` → `"grundbeat"`, `uebung` → `"pausen"`, sonst `"other"`.
  - Dazu `summary` und `setLocale`.
- Produces: `t()` und `tx()` aus `ui/i18n.ts` mit allen Texten des Specs.
- In `styles.css`: `:root { --tool-grundbeat: …; --tool-pausen: …; }` mit den Werten der Vibrato-Bereiche (`#7cb6f2`, `#c4ab7e`).

- [ ] **Step 1: Failing tests** in `tool.test.ts`:
  - `"summary names the first step not passed"`: ohne Runden „Weiter: P1 Zwei Takte Klick, ein Takt Pause“. Mit drei bestandenen Runden P1 in Folge kommt P2. Sind alle bestanden, heißt es „Alle Stufen bestanden“.
  - `"areas by route"`.
  - `"home: the Grundbeat card shows today's reference per input, the list shows progress and the tempo of the last pass"`: Seite in happy-dom einhängen. Mit einer Grundbeat-Runde von heute (Maus, Bezug −12/9) steht „12 ms früh ±9 ms“ auf der Karte. P1 mit drei bestandenen Runden bei 90 BPM zeigt „bestanden bei 90 BPM“, P2 mit einer bestandenen „1 von 3 in Folge“. Ohne Runde von heute steht „Heute noch nicht gemessen“.
- [ ] **Step 2:** `npx vitest run src/tools/timing/tool.test.ts`. Erwartet: FAIL.
- [ ] **Step 3:** Umsetzen:
  - Die Startseite ist wie `src/tools/vibrato/ui/exercises.ts` → `exercisesPage` gebaut (`.tools.list`, `.tool`, `.step`, `.tool-meta`), mit der Karte „Grundbeat“ davor (`.tool-lead`). Darunter steht `app.practiceView(el)`.
  - Das Logo: Strich-Icon 24×24, `currentColor`, ein senkrechter Taktstrich und ein Punkt kurz davor.
- [ ] **Step 4:** Prüfen:
  - `npx vitest run src/tools/timing src/shell src/shared/styles-scope.test.ts` und `npx tsc --noEmit -p .` müssen grün sein.
  - `npm run build` muss `dist/timing.html` erzeugen.
  - `npm run check:file` muss 6/6 ok melden.
- [ ] **Step 5: Commit** `feat(timing): the Timing Coach as a tool, its start page and its own file`.

### Task 6: Anschläge erfassen

**Files:**
- Create: `src/tools/timing/core/strokes.ts`
- Test: `src/tools/timing/core/strokes.test.ts`

**Interfaces:**
- Consumes: `isOnset` (Task 1), `createFrameAnalyzer`, `type Frame` aus `src/shared/measure/tracker.ts`.
- Produces:
  ```ts
  /** Guitar: frames in, stroke times out (ctx seconds minus latency, as ms). */
  export function strokeDetector(o: { thr: number; latencySec: number; onStroke(ms: number): void }): (f: Frame) => void;
  /** Mouse or keys on root: event.timeStamp of each stroke; controls and the page head do not count. Returns off(). */
  export function handStrokes(root: HTMLElement, kind: "mouse" | "keys", onStroke: (ms: number) => void): () => void;
  ```
- Für die Maus zählt `pointerdown` mit `button === 0`, nicht auf `button, a, input, select, label, summary, .head`, und ruft `preventDefault()`.
- Für die Tasten zählt `keydown` auf `window` mit `/^[a-zäöü]$/i`, ohne `repeat`, ohne Strg, Alt oder Meta, und nicht in `input, select`.

- [ ] **Step 1: Failing tests:**
  - `"a rise over the threshold is a stroke at its frame time minus the latency"`: Frames mit `rmsS` 0,001 → 0,05 bei `t = 2.0`, `latencySec` 0,03, also ein Anschlag bei `1970`.
  - `"a ringing string is one stroke until it falls and rises again"`.
  - `"mouse: a click on the page counts, on a button or in the head it does not"` (Review Focus 4): `pointerdown` auf `root` zählt. Auf einem `<button>` in `root` zählt es nicht, ebenso in `.head` oder mit `button: 2`.
  - `"keys: letters count once, Space, repeats and Ctrl+R do not"` (Review Focus 4).
  - `"off() stops counting"`.
- [ ] **Step 2:** `npx vitest run src/tools/timing/core/strokes.test.ts`. Erwartet: FAIL.
- [ ] **Step 3:** Umsetzen.
- [ ] **Step 4:** Die Tests laufen grün.
- [ ] **Step 5: Commit** `feat(timing): strokes from the guitar, the mouse and the keys`.

### Task 7: Die Übungsseite (Grundbeat und P)

**Files:**
- Create: `src/tools/timing/ui/draw.ts` (SVG-Strings), `src/tools/timing/ui/round.ts` (die Seite)
- Modify: `src/tools/timing/tool.ts` (Platzhalter ersetzen), `src/tools/timing/styles.css`, `src/tools/timing/ui/i18n.ts`
- Test: `src/tools/timing/ui/draw.test.ts`, `src/tools/timing/ui/round.test.ts`

**Interfaces:**
- Consumes:
  - Task 3 (`planOf`, `scoreGrund`, `scoreP`, `refFor`, `passCount`, `TOL_MS`, `BPM`), Task 4 (`Run`), Task 6 (`strokeDetector`, `handStrokes`).
  - Task 2 (`app.quiet?.(on)`), Task 1 (`ctxToPerfMs`).
  - Aus der Messschicht: `engine`, `inputRow`, `isSetUp`, `threshold`, `createFrameAnalyzer`.
  - Aus shared: `playClicks`/`fromList`, `stepper`, `kbd`, `legend`.
- Produces:
  ```ts
  // draw.ts
  export function rasterSvg(o: { width: number; plan: Plan; offs: (number | null)[]; ref: Ref; reveal: boolean; reentries?: { i: number; v: number | null }[] }): string; // inner SVG + viewBox
  export function rulerSvg(o: { width: number; offs: (number | null)[]; ref: Ref }): string;
  // round.ts
  export const grundPage: Page;    // route grundbeat
  export const exercisePage: Page; // route uebung/<id>, unknown id → back link and a line
  ```

Die Seite, wie im Spec unter „Eine Übungsseite“ und „Bedienung“ beschrieben:
- **Klick:** Mit der Gitarre spielt er auf `engine.ctx`, die Anschläge kommen aus `engine.onChunk` → Analyzer → `strokeDetector`. Mit Maus oder Tasten nimmt die Seite einen eigenen `AudioContext` und rechnet die Klickzeiten mit `ctxToPerfMs` beim ersten Klick um (so wie `start()` im Prototyp).
- **Ende der Runde:** über `setInterval` 100 ms nach dem letzten Schlag plus `spb`. Dann `scoreGrund` oder `scoreP`, die `Run` an `app.state.runs` anhängen, `app.save()`, das Ergebnis zeigen.
- **Pause:** Taktleiste, Beat-Anzeige, Bühne und Raster ändern sich nicht. Im Raster stehen während der Runde nur Punkte von Schlägen mit Klick.
- **Während der Runde:** `quiet(true)`, die Eingabezeile ist `visibility: hidden`. Am Ende und beim Abbruch `quiet(false)`.
- **Abbruch:** durch `onHold(true)`, die Leertaste und das Verlassen der Seite. Abgebrochene Runden werden nicht gespeichert.
- **Mikrofon:** Bei `calibration.inputType === "mic"` steht über dem Start-Knopf der Hinweis auf Kopfhörer.
- **Ohne gemessene Verzögerung** (Gitarre): der Hinweis aus dem Vibrato Coach mit Link nach `#/gitarre`.
- **Übungszeit:** Jeder Klick ruft `app.ping?.()`, das Ende oder der Abbruch `app.pauseTracking?.()`.
- **Nach der Runde:** R wiederholt sie.
- **Zählweise bei P:** eine Auswahl „3 in Folge“ oder „3 insgesamt“ → `settings.inARow[id]`.

- [ ] **Step 1: Failing tests** in `draw.test.ts`:
  - `"pause dots only when revealed"`: `rasterSvg` mit `reveal: false` enthält keinen Kreis in `var(--accent)` für Pausenschläge. Mit `true` sind alle Pausenschläge da.
  - `"a re-entry ring is ok inside 30 ms, bad outside, with its signed value"`.
  - `"values beyond ±80 sit on the edge"`.
  - `"ruler: one tick per stroke and the headline '12 ms früh ±9 ms'"`.
- [ ] **Step 2: Failing tests** in `round.test.ts`. Den Harness bauen wie in `src/tools/notes/ui/drill-guitar.test.ts`: falscher `AudioContext` mit gesteuertem `currentTime` und `getOutputTimestamp`, falsches `raf`, `vi.useFakeTimers()`, Eingabe `"keys"`. Die Tests:
  - `"Space starts a round, quiet is on, the input row hides"`.
  - `"in a pause nothing on the page changes"`: P3 starten, in den ersten Pausentakt vorspulen, `innerHTML` von `[data-bars]`, `[data-beats]`, `.stage` und `[data-raster]` merken, um einen Schlag vorspulen und eine Taste drücken. Alles ist gleich geblieben.
  - `"a full round with strokes on every beat stores one run and shows the result"`: Grundbeat mit Tasten auf jedem Schlag ergibt einen `Run` (`ex "grund"`, 32 `offs`, `ref` gesetzt), das Lineal und die vier Kacheln. Danach ist `quiet(false)`.
  - `"P3 shows three tiles: Tempo ohne Klick, Größter Wiedereinstieg, Anschläge"`.
  - `"held, Space or leaving the page aborts without storing"` (Review Focus 3): je Fall ist `app.state.runs.length` unverändert, `quiet` zuletzt `false`, und nach `vi.advanceTimersByTime(60000)` wird nichts mehr gespeichert.
  - `"the reference line names today's Grundbeat, or the fallback with a link"`.
  - `"the tempo stepper, the input switch and the count rule are saved in settings"`.
  - `"a Grundbeat with fewer than 24 strokes stores a run without ref and says 'Zu wenige Anschläge erkannt (n von 32)'"`.
  - `"R repeats a finished round, every click pings the practice time"`.
- [ ] **Step 3:** `npx vitest run src/tools/timing/ui`. Erwartet: FAIL.
- [ ] **Step 4:** `draw.ts` umsetzen (aus `raster` und `ruler` des Prototyps, ohne Histogramm), dann `round.ts`. Das CSS für Taktleiste, Raster und Lineal übernehmen (aus `.superpowers/prototypes/timing/proto.css`, `.bars`, `.raster`, `.ruler`, `.pauses`, `.verdict`), alles unter `[data-tool="timing"]`, dazu die Regel für schmale Bildschirme (≤ 480 px).
- [ ] **Step 5:** `npx vitest run src/tools/timing` und `npx tsc --noEmit -p .`. Erwartet: grün.
- [ ] **Step 6: Commit** `feat(timing): the round page, its raster and the Grundbeat ruler`.

### Task 8: Doku und Prüfung im Browser

**Files:**
- Modify: `AGENTS.md` (Absatz „What this is“: Build-Liste und `dist/timing.html`; Tabelle: eine Zeile `src/tools/timing/`; Abschnitt „Commands“: Build-Zeile), `README.md` (das Werkzeug in der Liste)

- [ ] **Step 1:** Die Doku ergänzen. In der Tabellenzeile stehen: `core/plan.ts`, `core/score.ts` (die Zuordnung folgt dem Spieler in der Pause), `core/strokes.ts`, `data.ts` (Runden als Zeilen in `timing.runs`), `ui/round.ts`, `ui/draw.ts`.
- [ ] **Step 2:** `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file`. Erwartet: alles grün, 6/6 Dateien ok.
- [ ] **Step 3:** In Edge mit Fake-Mikrofon (`--use-file-for-fake-audio-capture`) und in Firefox prüfen:
  - `dist/index.html#/timing`, `#/timing/grundbeat` und `#/timing/uebung/p3`, hell und dunkel, bei 390 und 1200 px.
  - Eine Runde mit der Maus durchspielen.
  - Prüfen, dass die Zeiten der Leiste während der Runde verdeckt sind.
  - Prüfen, dass `dist/timing.html` startet.
- [ ] **Step 4: Commit** `docs: the Timing Coach in AGENTS and README`.
