# Werkzeugleiste, Schritt 1: Grundgerüst – Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Ziel:** Übungszeit, Stoppuhr und Timer sitzen in einer schmalen Leiste mit einem Platz pro Werkzeug und einem Feld darüber.

**Aufbau:** `bar.ts` zeichnet Plätze, Feld und Einklappen und kennt keine Werkzeuge. `tracker.ts` behält die Zeitlogik und übergibt drei Plätze. Seine Schnittstelle zu `boot.ts` bleibt gleich.

**Technik:** TypeScript (strict), DOM und Template-Strings, Vitest mit happy-dom, keine neue Abhängigkeit.

**Spec:** `docs/superpowers/specs/2026-12-14-werkzeugleiste-design.md`. Optische Vorlage: `.superpowers/prototypes/werkzeugleiste/`, Variante A (Maße übernehmen, Code nicht).

## Globale Vorgaben

- Nur Schritt 1. Kein Stimmgerät, kein Metronom, keine Anmeldung von Werkzeugen, kein „Feld geht zu“-Signal.
- Zeitlogik in `practice.ts`, gespeicherte Daten und `DB_VERSION` bleiben unverändert.
- `mountTracker(app, tool)` gibt weiter `ping`, `route`, `pauseAuto`, `render`, `destroy` zurück; `boot.ts` ändert sich nicht.
- Die Leiste baut ihr DOM einmal. Danach ändern sich nur Texte, Klassen und `hidden`, damit jede Sekunde weder Fokus noch Feld verloren gehen.
- Texte in `de` und `en`; Code und Kommentare auf Englisch. CSS in `src/shared/styles.css` an der Stelle der heutigen `.tracker`-Regeln, nur mit Tokens.
- Vitest aus `C:/dev/git/inlay-sessions`. Branch `tool-bar` von `main`. **Kein Commit und kein Push ohne Auftrag.**

## Review Focus

1. Leertaste bei laufender Übung, nachdem man mit der Maus den Timer gestartet hat: Sie gehört der Übung, der Timer läuft weiter. → Aufgabe 1
2. Offenes Feld über viele Sekunden: Fokus und Feld bleiben, während die Zahlen laufen. → Aufgabe 1
3. Zeiten ab einer Stunde (`1:02:03`) in zwei Plätzen auf 390 px: Die Leiste bleibt im Bild. → Aufgabe 3
4. Seite gewechselt bei offenem Feld und laufender Stoppuhr: Das Feld geht zu, die Uhr läuft weiter, die Zeit zählt ab dann für die neue Seite. → Aufgabe 2
5. Timer läuft ab, während die Leiste eingeklappt ist: Sie blinkt, der Ton kommt, beim Ausklappen steht 00:00. → Aufgabe 2

---

### Aufgabe 1: Die Leiste

**Files:** Create `src/shell/bar.ts`, `src/shell/bar.test.ts`; Modify `src/shell/i18n.ts`

**Interfaces – Produces:**
```ts
export type BarTool = {
  id: string;
  name: string;                 // label of the slot and heading of its panel
  icon: string;
  value(now: number): string | null;   // beside the icon; null: at rest, icon only
  running(now: number): boolean;       // accent colour, and shown while the bar is collapsed
  toggle?: { label: string; run(): void }; // the button beside the value: pause or go on
  panel(el: HTMLElement): (now: number) => void; // fills the panel once, returns what updates it
};
export function createBar(o: {
  label: string;                // of the region
  lead: { tool: BarTool; word: string; rest(now: number): string }; // "Heute"; rest: what the collapsed bar says when nothing runs
  tools: BarTool[];
  collapsed: () => boolean;
  setCollapsed: (v: boolean) => void;
}): { el: HTMLElement; update(now: number): void; close(): void; flash(): void; destroy(): void };
```
Haken im DOM: `.tool-bar` (Region), `[data-slot="<id>"]` mit `[data-open]`, `[data-value]`, `[data-toggle]`; `[data-panel]`; `[data-collapse]`; `[data-pill]`.

- [ ] **Tests** (erst rot), mit zwei einfachen Werkzeugen aus dem Test:
  - `at rest a slot is an icon with a name`: `value` null → `[data-value]` und `[data-toggle]` verborgen, `aria-label` ist der Name.
  - `a value brings its button`: Wert sichtbar; Klick auf `[data-toggle]` ruft `run` und öffnet kein Feld.
  - `one panel at a time`: Klick öffnet, Klick auf den anderen Platz wechselt, zweiter Klick schließt; `aria-expanded` stimmt.
  - `the panel is built once`: 60-mal `update` → `panel` einmal aufgerufen, ein fokussierter Knopf im Feld behält den Fokus.
  - `Esc closes and is used up`: ein Zuhörer auf `window` bekommt das Ereignis nicht, der Fokus geht auf den Platz zurück; ohne offenes Feld bekommt er es.
  - `a press outside closes, one inside does not`.
  - `Space and Enter on a button stay in the bar`: `keydown` darauf erreicht `window` nicht. Andere Tasten schon.
  - `a mouse click lets go of the focus, the keyboard keeps it`: Klick mit `detail: 1` → `document.activeElement` ist nicht der Knopf; mit `detail: 0` schon.
  - `collapsed it shows what runs, else the rest text`: zwei laufende → „00:04 · 04:59“; der Knopf klappt aus und hat `aria-expanded="false"`; Einklappen schließt das Feld.
  - `destroy removes the bar and its listeners`.
- [ ] **Umsetzen.** Esc und Klick daneben wie in `settings-menu.ts` (`keydown` auf `document` mit `stopPropagation`, `pointerdown` mit `capture`). Das Feld ist `role="group"` mit dem Namen des Werkzeugs und steht im DOM vor der Leiste.
- [ ] `npx vitest run src/shell`, `npx tsc --noEmit -p .` → grün.

---

### Aufgabe 2: Die Zeitfunktionen ziehen um

**Files:** Modify `src/shell/tracker.ts`, `src/shell/tracker.test.ts`, `src/shell/i18n.ts`

**Interfaces – Consumes:** Aufgabe 1

**Die drei Plätze:**

| Platz | `value` | `running` | `toggle` | Feld |
|---|---|---|---|---|
| `auto` (lead) | laufende Phase, sonst „12 min“ | automatische Phase offen und jünger als `IDLE_MS` | – | heute, laufende Phase, Schalter `[data-auto]`, Link `#/zeit` |
| `stopwatch` | Zeit, sobald > 0 oder laufend | `since !== null` | Pause/Weiter | `[data-sw]`, `[data-sw-toggle]`, `[data-sw-reset]` |
| `timer` | Restzeit, sobald gestartet oder angebrochen; abgelaufen „00:00“ | `since !== null` | Pause/Weiter; abgelaufen: dieselbe Zeit noch einmal | `[data-tm]`, `[data-preset]`, `[data-tm-toggle]`, `[data-tm-reset]` |

Ein gestellter, aber nicht gestarteter Timer steht nur im Feld. Ohne gestellte Zeit zeigt das Feld 10:00, denn so lange läuft er beim Start schon heute.

**Neue Texte** (`tracker` in `i18n.ts`): `bar` Werkzeuge/Tools · `autoOn` Automatisch erfassen/Track automatically · `phase` Laufende Phase/Current phase · `allTimes` Alle Zeiten/All times · `start` Start/Start · `pause` Pause/Pause · `goOn` Weiter/Go on · `minutes` min/min. Nicht mehr gebrauchte Schlüssel entfallen.

- [ ] **Vorhandene Tests anpassen:** Die Bedienung liegt jetzt im Feld, also vorher den Platz öffnen. Keine Aussage fällt weg; das Ausklappen beim Darüberfahren prüft `bar.test.ts`. Neu: Der eingeklappte Knopf klappt aus und speichert es.
- [ ] **Neue Tests** (erst rot):
  - `a paused stopwatch stays in the bar and goes on with one click`; nach Zurücksetzen nur noch das Symbol.
  - `a finished timer keeps 00:00 until it is reset`, auch wenn er eingeklappt ablief; `flash` genau einmal.
  - `a preset that is not started shows in the panel only`.
  - `a click on today changes nothing`: `settings.tracker.auto` bleibt `true`, erst der Schalter ändert es; ausgeschaltet bleibt der Punkt leer.
  - `route closes the panel and books the time`: Stoppuhr läuft weiter, zwei Einträge im Log wie im vorhandenen Test.
- [ ] **Umsetzen.** `clockText`, `persist`, `chime`, `ping`, `route`, `pauseAuto` bleiben wie sie sind. `route` ruft zusätzlich `bar.close()`. Das `AudioContext` für den Ton entsteht weiter beim Klick auf Start, auch beim `toggle` in der Leiste.
- [ ] `npm test`, `tsc` → grün.

---

### Aufgabe 3: Aussehen und Handy

**Files:** Modify `src/shared/styles.css:257-287` und `:325`

- [ ] **CSS:** Die `.tracker`- und `.tk-`-Regeln durch die neuen ersetzen, keine bleibt übrig (`grep -rn "tk-\|\.tracker" src` findet keine Regel mehr). Leiste 44 px hoch, Plätze 36 px breit, Feld 300 px. Breite höchstens `100vw - 16px`. Eintritt des Felds mit `rise-in`; bei weniger Bewegung entfällt er.
- [ ] **Bis 480 px** nach Spec §4, über Klassen an `.tool-bar` für „ein Wert“ und „zwei Werte“.
- [ ] `npm test`, `tsc`, `npm run build`, `npm run check:file` → ohne Fehler.
- [ ] **Sichtprüfung in Edge** (mit `--disable-extensions --no-first-run --disable-sync`, sonst stockt das Testfenster), hell und dunkel, 360, 390, 800 und 1200 px: Ruhe, Stoppuhr angehalten, beide laufend, beide über einer Stunde, jedes Feld, eingeklappt. Leiste und Feld liegen immer ganz im Bild, und die Leiste verschiebt sich beim Öffnen nicht.
- [ ] Auf echten Seiten: Karten (Leertaste nach Mausklick auf den Timer), Drill, Metronom, Startseite.

---

### Aufgabe 4: Abschluss

- [ ] AGENTS.md: in der Tabelle `bar.ts` (zeichnet Plätze und Feld, kennt keine Werkzeuge) neben `practice.ts` + `tracker.ts`.
- [ ] Unabhängiges Review, Befunde beheben, melden und nach dem Commit fragen.
