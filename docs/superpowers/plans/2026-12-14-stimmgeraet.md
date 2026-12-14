# Stimmgerät in der Werkzeugleiste – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Ein Platz in der Leiste öffnet ein schlichtes Stimmgerät mit Strich und Strobe; die Seite darunter zählt solange nichts davon mit.

**Aufbau:** `tuning.ts` macht aus Messungen Note, Abweichung und Strobe-Lauf, ohne DOM. `tuner.ts` ist der Platz: Eingang auf und zu, zeichnen. Seiten melden über `onHold` an, was sie beim Stimmen tun.

**Technik:** TypeScript (strict), vorhandener `NoteTracker`, `openSaved` und `openShared`, Vitest mit happy-dom, keine neue Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-12-14-stimmgeraet-design.md`. Optische Vorlage: `.superpowers/prototypes/stimmgeraet/` (Maße übernehmen, Code nicht).

## Globale Vorgaben

- Keine Saitenreihe, keine Rundskala, keine Hertz-Angabe, kein Referenzton, keine neuen gespeicherten Daten.
- „stimmt“ ab ±3 Cent. Strich: Mittel aus 8 Messungen, gleitet mit 60 ms. Strobe: Mittel aus 16, steht unter 0,7 Cent, sonst 5,5 px je Sekunde und Cent.
- `NoteTracker`, `centsOff`, die kleinen Anzeigen und die Gitarren-Seite bleiben unverändert.
- Das Stimmgerät liest `shared.settings.input` und `calibration.a4`, schreibt aber nichts hinein.
- Texte in `de` und `en`; Code und Kommentare auf Englisch. CSS bei den `.tool-bar`-Regeln in `src/shared/styles.css`, nur Tokens.
- Vitest aus `C:/dev/git/inlay-sessions`. Branch `tool-bar`. **Commit und Push nur auf Auftrag.**

## Review Focus

1. Feld auf und sofort wieder zu, während der Browser noch nach dem Mikrofon fragt: Der Eingang bleibt nicht offen. → Aufgabe 2
2. Stimmgerät auf einer Seite, die den Eingang schon offen hat: Nach dem Schließen hört die Seite unverändert weiter. → Aufgabe 2
3. Seitenwechsel bei offenem Stimmgerät: Die alte Seite beginnt nicht noch einmal zu messen. → Aufgabe 3
4. Kabel gezogen beim Stimmen: Text statt eingefrorener Anzeige; nächstes Öffnen versucht es neu. → Aufgabe 2
5. Sprache oder Notennamen gewechselt, anderer Tab speichert, während das Feld offen ist: Eingang zu, Seite nicht dauerhaft angehalten. → Aufgabe 3

---

### Aufgabe 1: Messen

**Files:** Create `src/shared/audio/tuning.ts`, `tuning.test.ts`

**Interfaces – Produces:**
```ts
export const TUNED_CENTS = 3;
export type Reading = { midi: number; cents: number; fine: number }; // cents: mean of 8 for the stroke; fine: mean of 16 for the strobe; both unrounded
export class Tuning {
  constructor(sampleRate: number, o: { gateDb: number; a4: number; detector: Detector });
  frame(buf: Float32Array, tMs: number): Reading | null; // null: silence
}
export function strobeStep(fine: number, dtMs: number): number; // px; 0 below 0.7 cent
```

- [ ] **Tests** (erst rot), mit `tone()` aus `test-signals.ts`:
  - `reads parts of a cent`: Ton 1,4 Cent über A2 → `cents` `toBeCloseTo(1.4, 0)` und nicht ganzzahlig; `NoteFrame.cents` wäre 1.
  - `follows the concert pitch`: 442 Hz bei `a4` 442 → A4, 0 Cent; bei 440 → +7,9.
  - `a new note starts afresh`: nach E2 +20 Cent direkt A2 −10 Cent → keine Mischung, sobald A2 stabil ist.
  - `silence empties it`: unter der Schwelle → `null`; danach zählen alte Werte nicht mehr mit.
  - `a pluck of the same string does not blink`: laut, aber noch nicht wieder stabil → der letzte Wert bleibt.
  - `an overtone does not change the note`: F♯2, dann F♯4 ohne neuen Anschlag → weiter F♯2.
  - `strobeStep`: 0,6 → 0; 20 Cent über 1000 ms → 110; negativ läuft nach links.
- [ ] **Umsetzen.** Abweichung aus `NoteFrame.hz`: `100 * (midiFromHz(hz, a4) - stable)`, denn `cents` ist gerundet.
- [ ] `npx vitest run src/shared/audio`, `npx tsc --noEmit -p .` → grün.

---

### Aufgabe 2: Der Platz und sein Feld

**Files:** Create `src/shell/tuner.ts`, `tuner.test.ts`; Modify `src/shell/bar.ts`, `bar.test.ts`, `tracker.ts`, `i18n.ts`, `src/shared/styles.css`

**Interfaces:**
```ts
// bar.ts – a panel learns that it closes, and may close itself
panel(el: HTMLElement, close: () => void): { update?(now: number): void; close?(): void };
// tuner.ts
export function createTuner(o: { shared: () => Shared; hold: (on: boolean) => void; deps?: Partial<GuitarDeps> }): BarTool;
// tracker.ts – further slots after stopwatch and timer
mountTracker(app, tool, more: BarTool[] = []);
```
Haken: `[data-slot="tuner"]`, `.tn` mit `data-state` `wait | idle | on | tuned | error`, `[data-note]`, `[data-cents]`, `[data-needle]`, `[data-strobe]`, `[data-a4]`.

**Texte** (`tracker` in `i18n.ts`): `tuner` Stimmgerät/Tuner · `tunerWait` Eingang wird geöffnet …/Opening the input … · `tunerIdle` Spiel eine Saite/Play a string · `tuned` stimmt/in tune · `cent(c)` „+18 Cent“/“+18 cents”. Fehler: die vorhandenen `guitar.errors`, `guitar.ended`, `guitar.fallback`, dazu Link `#/gitarre` mit einem vorhandenen Text.

- [ ] **`bar.test.ts`** (erst rot): `close` des Felds läuft genau einmal bei jedem Weg: zweiter Klick, anderer Platz, Esc, Klick daneben, Einklappen, `close()`, `destroy()`. Die drei Zeit-Plätze geben `{ update }` zurück.
- [ ] **`tuner.test.ts`** (erst rot), Eingang, `raf` und Uhr wie in `guitar-page.test.ts` vorgetäuscht:
  - `opens with the panel, closes with it`; `hold(true)` und `hold(false)` je einmal, in dieser Reihenfolge.
  - `closed while the browser still asks`: Feld zu, dann liefert `openInput` → sofort `close()` am Eingang, kein `raf` läuft.
  - `shows note, cents and the stroke`: 18 Cent zu hoch → „A₂“, „+18 Cent“, Strich bei 18 %; 1 Cent → „stimmt“, `data-state="tuned"`.
  - `the strobe runs with the deviation`: bei +20 wächst der Versatz, bei −20 fällt er, bei 0 steht er.
  - `silence`: „Spiel eine Saite“, kein Strich, der Strobe steht.
  - `every error has its text and a link to the guitar page`, je `InputErrorKind`.
  - `the device goes while tuning`: `onEnded` → Text, kein Strich; erneutes Öffnen ruft `openInput` wieder.
  - `uses the saved channel, the first when the device lacks it; changes no setting`: `shared.settings` danach unverändert, auch mit Ersatzgerät.
  - `names the concert pitch only when it is not 440`.
  - `Space closes it and goes on to the page`: `window` bekommt das Ereignis, das Feld ist da schon zu und `hold(false)` gelaufen. In einem Eingabefeld und auf Knöpfen der Leiste gilt das nicht.
- [ ] **Umsetzen.** Zeichnen mit eigenem `raf` nur bei offenem Feld. Für die Leertaste ein `keydown` auf `document` mit `capture`, nur solange offen. Einmal gebautes DOM, geschrieben wird nur Geändertes.
- [ ] **CSS** aus dem Prototyp: Linie `.gt-scale`/`.gt-needle` wiederverwenden, drei Streifen 32, 16 und 8 px, seitlich ausgeblendet, grün bei „stimmt“. `prefers-reduced-motion`: `[data-strobe]` entfällt. Feste Höhe in allen Zuständen. Bis 480 px und `[data-values="2"]`: Übungszeit und erste Trennlinie entfallen.
- [ ] `npm test`, `tsc` → grün.

---

### Aufgabe 3: Die Seiten halten an

**Files:** Modify `src/shell/types.ts`, `boot.ts`, `boot.test.ts`; `src/tools/notes/ui/session.ts`, `drill.ts`; `src/tools/vibrato/ui/exercises.ts`, `free.ts`; `src/tools/bends/ui/measure.ts`; `src/tools/metronome/ui/page.ts`; Tests jeweils daneben (`vibrato/tool.test.ts`)

**Interfaces – Produces:**
```ts
// ToolCtx
/** What the page does while something else needs the guitar and its quiet (the tuner). Forgotten with the page. */
onHold(cb: (held: boolean) => void): void;
```

| Seite | `held = true` | `held = false` |
|---|---|---|
| `session.ts` | `pause()`, wenn `asking` oder `feedback` | – |
| `drill.ts` | `stop()`, wenn `running` oder `pendingStart`; Sekunden-Timer von Schritt 1 aus; in `followMode()` Anschläge verwerfen | in `followMode()` wieder folgen |
| `exercises.ts` | `stop(false)`, wenn `running` | – |
| `free.ts` | `live` beenden, Klick aus, `pauseTracking` | `restart()`, Klick wieder an, wenn er an war |
| `measure.ts` | `live` beenden, `pauseTracking` | `restart()` |
| `page.ts` | `stop()`, wenn der Klick läuft | – |

- [ ] **Tests** (erst rot):
  - `boot.test.ts`: Eine Seite meldet sich an und bekommt `true` und `false`; nach einem Seitenwechsel bekommt sie nichts mehr, auch nicht das `false` vom Schließen des Felds. Nach `onLocale` bei offenem Stimmgerät ist der Eingang zu und die Seite nicht angehalten.
  - `session`: offene Frage, `held` → „Pausiert“, ein Anschlag ändert nichts an `attempts`; ohne laufende Frage passiert nichts; in allen drei Modi.
  - `drill`: laufende Runde hält an; Schritt 1 mit Gitarre: Anschläge während `held` bewegen nichts, danach wieder.
  - `exercises`: laufender Versuch → nichts in `state.attempts`.
  - `free` und `measure`: Ein Ton während `held` ergibt keine Zeile, einer danach schon. Auch dann keine, wenn der Eingang währenddessen neu aufgeht (`inputRow` ruft dabei `restart`).
  - `page`: der Klick verstummt.
- [ ] **Umsetzen.** `boot.ts` merkt sich genau eine Funktion und vergisst sie in `render()` **vor** `tracker.route()`, weil das die Leiste schließt. `createTuner` bekommt sie über `hold`, auch beim Neuaufbau in `onLocale`. In `free.ts` und `measure.ts` beginnt `restart()` mit einer Prüfung auf „angehalten“.
- [ ] `npm test`, `tsc` → grün.

---

### Aufgabe 4: Prüfen und abschließen

- [ ] AGENTS.md: `tuner.ts` in der Zeile zu `bar.ts`, `tuning.ts` in der Audio-Liste, `onHold` im Abschnitt „Adding a tool“ (jede Seite, die zuhört oder klickt, meldet sich an).
- [ ] `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` → ohne Fehler.
- [ ] **Edge mit einer WAV-Datei als Mikrofon** (AGENTS.md, „Verifying UI changes“): leicht verstimmtes A2, Feld auf jeder Seite aus der Tabelle öffnen und schließen; nichts landet in Auswertung oder Lernstand. Mikrofon-Anzeige des Browsers geht nach dem Schließen aus.
- [ ] **Sichtprüfung in Edge und Firefox**, hell und dunkel, 360, 390 und 1200 px: warten, still, daneben, stimmt, Fehler, anderer Kammerton; Leiste mit zwei Zeiten über einer Stunde auf 360 px.
- [ ] Genauigkeit mit der Messung aus der Spec (§7) gegen `Tuning` wiederholen und die Zahlen dort anpassen.
- [ ] Melden, Nutzer mit echter Gitarre testen lassen, nach dem Commit fragen.
