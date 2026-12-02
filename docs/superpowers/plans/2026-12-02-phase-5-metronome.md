# Phase 5: Inlay Metronome – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Das alte Metronom (`C:\dev\git\Metronome` @71f040f) als Werkzeug `metronome` im Toolkit, mit gemeinsamer Klick-Engine.

**Architecture:** Lookahead-Planer und Klick-Stimme in `src/shared/clicks/`; Metronom-Logik, Abspielen und Seite in `src/tools/metronome/`. Vibrato nutzt die Engine mit unverändertem Klang.

**Tech Stack:** TypeScript, Vite, Vitest (happy-dom), Web Audio.

**Spec:** `docs/superpowers/specs/2026-12-02-phase-5-metronome-design.md`

## Global Constraints

- Branch `phase-3` (vom Nutzer so gewünscht), nicht mergen.
- Werte aus dem Original unverändert:
  - Lookahead 25 ms, Vorausplanung 0,1 s, Startversatz 0,05 s.
  - Klang: Click 1500/1000 Hz, Beep 1800/1200 Hz, Wood 900/500 Hz (Dreieck); Gain `volume/100 · {0, 0,4, 0,7, 1,0}`; Hüllkurve 0,001 s an, 0,05 s ab, Stopp nach 0,06 s.
- Grenzen: BPM 20–400, Prozent 50–150, Delta 10–90, Einzählen 0–16, Muster 1–64 × 1–64.
- Werkzeugregeln aus AGENTS.md:
  - CSS nur Metronom-eigenes in `tools/metronome/styles.css`, begrenzt auf `[data-tool="metronome"]`; allgemeine Bausteine nach `shared`.
  - Kein Import aus anderen Werkzeugen; Texte de und en.
- Notes' Drill bleibt unberührt.

## Review Focus

1. **Seitenwechsel beim Spielen:** stoppt sofort, kein Klick danach, Timer weg.
2. **Ramp:** Ziel während des Laufs geändert; winzige Schritte bleiben nicht hängen (Original-Tests).
3. **Practice-Pause:** schiebt den Takt nicht weiter (Original-Kommentar in `scheduleBeat`).
4. **Kaputte oder alte Speicherstände** (Legacy mit `subdivision`/`accentPattern`): werden übernommen statt verworfen.
5. **Audio blockiert** (`resume` lehnt ab): Hinweis statt stiller Seite.

---

### Task 1: Gemeinsame Klick-Engine

**Files:** Create `src/shared/clicks/engine.ts` + `engine.test.ts`; Modify `src/shared/measure/clicks.ts`.

**Produces:**
- `voice(ctx, time, o: { hz: number; gain: number; durSec: number; type?: OscillatorType; attackSec?: number }): OscillatorNode`.
- `schedule(ctx, nextTime: () => number | null, onEvent: (time: number) => void, o?: { lookaheadMs?: number; aheadSec?: number }): { stop(): void }`. Der Planer ruft `onEvent(t)` für jedes `t < ctx.currentTime + aheadSec`, bis `nextTime()` null ist.

- [ ] Test: Planer plant genau die Ereignisse im Fenster, stoppt sauber, kein Ereignis nach `stop()`; `voice` setzt Frequenz, Gain-Hüllkurve, Start und Stopp.
- [ ] Implementieren; `playClicks` in `shared/measure/clicks.ts` darauf umbauen. Vibratos Klicktests laufen unverändert.
- [ ] Commit `feat(shared): one click engine for metronome and coaches`

### Task 2: Metronom-Logik

**Files:** Create `src/tools/metronome/core/logic.ts` + `logic.test.ts`.

**Produces:** alle Funktionen des Logikblocks außer `resolveTheme`, mit Typen: `Pattern = { beats; division; preset: string; levels: number[] }`, `LEVEL_*`, `PATTERN_PRESETS`, `clampBpm`, `clampBpmPercent`, `computeEffectiveBpm`, `slotIntervalSeconds`, `levelGainFactor`, `cyclePatternLevel`, `patternLevelAt`, `buildPresetLevels`, `presetForPattern`, `resizePatternLevels`, `normalizePattern`, `migrateLegacyPattern`, `bpmFromTapTimestamps`, `advanceRampRuntime`, `computeNextRampBpm`, `barsToBeats`, `computeSlowBpm`, `buildPracticePhaseSequence`, `practiceSegmentIndex`, `practicePhasePosition`, `clampCountIn`, `clampPositiveInt`, `wasValueClamped`, `buildQuickSelectValues`, `patternVerticalNeighbor`, `deserializeSettings`.

- [ ] Alte Tests (`tests/logic.test.js`) nach Vitest übertragen, ohne die Theme-Tests; FAIL (Modul fehlt).
- [ ] Implementieren; alle grün.
- [ ] Commit `feat(metronome): the metronome's logic with its tests`

### Task 3: Werkzeug, Daten, Übernahme

**Files:** Create `src/tools/metronome/{tool.ts,data.ts,legacy.ts,ui/i18n.ts,styles.css}`, `metronome.html`, `src/entries/metronome.ts`; Modify `src/entries/toolkit.ts`, `scripts/build.mjs`, `vite.config.ts`, `scripts/file-check.mjs`.

**Produces:**
- `MetronomeState = { sound: "click"|"beep"|"wood"; volume: number; countInBeats: number; pattern: Pattern; patternEditorOpen: boolean; metronome: { bpm; percent }; ramp: { startBpm; stopBpm; scaleMode: "percent"|"fixed"; scaleAmount; stepBars }; practice: { baseBpm; deltaPercent; barsPerPhase; breakBeats } }`, Standard wie das Original.
- `normalizeState` feldweise mit den Grenzen; idb nur kv `settings`.
- Legacy `metronome-v1`: liest `guitarMetronomeSettings` (deserialize + `migrateLegacyPattern`), nie schreibend.
- Routen `""`, `ramp`, `practice`; `area` → `metronom`/`ramp`/`practice`; Kachel „<Modus> · <BPM> BPM“.

- [ ] Tests: Normalisierung inkl. Grenzen und Müll; Übernahme alter Stände (mit Muster, alt mit `subdivision`/`accentPattern`, kaputt); Routen/Bereiche/Kachel. FAIL.
- [ ] Implementieren (Seite vorerst schlicht), Suite/tsc/build grün, `check:file` fünf Dateien.
- [ ] Commit `feat(metronome): Inlay Metronome as a tool, with the old settings taken over`

### Task 4: Abspielen

**Files:** Create `src/tools/metronome/core/player.ts` + `player.test.ts`.

**Produces:** `createPlayer(ctx: AudioContext, get: () => MetronomeState, mode: () => Mode, onBeat: (b: BeatView) => void): { start(): boolean; stop(): void; playing(): boolean }` mit `BeatView = { kind: "countin"|"beat"; dot: number; dots: number; accent: boolean; bpm: number; countIn?: number; ramp?: { currentBpm; direction }; practiceSegment?: number; slot: number }` (Rückmeldung zum Zeitpunkt des Klangs).

- [ ] Tests mit Fake-Context:
  - Klickzeiten und Stufen eines Musters;
  - Einzählen mit Countdown, danach Takt ab Schlag 1;
  - Ramp-Schritte nach N Takten;
  - Practice-Folge mit Pause ohne Taktfortschritt;
  - Stopp: keine weiteren Klicks.
  FAIL.
- [ ] Implementieren (Logik aus `scheduleBeat`/`scheduleCountInBeat`/`startPlayback`).
- [ ] Commit `feat(metronome): playback with count-in, ramp and practice`

### Task 5: Seite

**Files:** Create `src/tools/metronome/ui/page.ts` (+ Tests), `src/shared/stepper.ts` (+ Test, CSS in shared); Modify `styles.css`.

**Produces:** die Seite laut Spec (Kopfzeile, Modus-Reiter als Links, Bühne, Rhythmus-Editor, Modus-Felder mit Stepper/Regler/Schnellauswahl/Tap), Tastatur, Stopp beim Verlassen, Übungszeit-Ping pro gespieltem Takt.

- [ ] Tests (happy-dom, Fake-Audio):
  - Start/Stopp per Knopf und Leertaste;
  - Pfeile ändern das BPM;
  - Raster: Klick/Shift-Klick/Pfeiltasten;
  - Vorlage setzt das Muster;
  - Stepper/Schnellauswahl speichern;
  - Verlassen stoppt.
  FAIL.
- [ ] Implementieren.
- [ ] Commit `feat(metronome): the metronome page`

### Task 6: Doku, Abnahme

- [ ] README/AGENTS (Werkzeug, Klick-Engine), Lizenz-Test für `metronome.html` (enthält kein pitchy? prüfen).
- [ ] Browser: Screenshots beider Themes; Klickzeiten im echten Edge (AudioContext-Zeit) bei 120 BPM ±2 ms; Notes-Seiten pixelgleich zu vorher.
- [ ] Commit `docs: phase 5 metronome`, dann Gesamt-Review.
