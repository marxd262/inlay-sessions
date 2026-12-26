# AGENTS.md

Guide for AI coding agents working on Inlay Sessions. Read this before changing code. For what the app does, see [README.md](README.md); for why it is built this way, see [docs/design](docs/design) and [docs/superpowers/specs](docs/superpowers/specs) (German). Inlay Notes' own design documents (from NoteLearner) are in [docs/notes/design](docs/notes/design).

## What this is

A set of guitar practice tools on one shell. `npm run build` produces self-contained files (via `vite-plugin-singlefile`) that users open from disk over `file://`: `dist/index.html` with every tool and one file per tool (`dist/notes.html`, `dist/vibrato.html`, `dist/bends.html`, `dist/metronome.html`, `dist/timing.html`). There is no server and no backend. The one runtime dependency is `pitchy` (with `fft.js`, both MIT) for the measuring layer and Notes' note detection; its license notice stays at the top of every HTML page (`src/shell/license.test.ts`). Everything must keep working from `file://`, so do not use ES-module workers, fetch calls to local files, or anything else that needs an origin.

Stack: TypeScript (strict), Vite, Vitest with happy-dom, plain DOM and template strings. There is no framework, so do not add one.

## Commands

```sh
npm install
npm test                 # vitest run — the whole suite
npx tsc --noEmit -p .    # type check (tests included)
npm run build            # dist/index.html, notes.html, vibrato.html, bends.html, metronome.html, timing.html: one Vite run per file (scripts/build.mjs)
npm run check:file       # opens the six built files over file:// in headless Edge and fails on errors
npm run sweep            # parameter sweep of the measuring layer (SWEEP=1 to run it)
npm run dev              # dev server for the toolkit; npm run dev:notes for Inlay Notes alone
```

- **Windows:** run Vitest from a path with an uppercase drive letter (`cd C:/dev/...`); started from `c:/...` the suite fails.
- Run tests, tsc and build before you call a change done.
- Every push to `main` runs `.github/workflows/pages.yml`: type check, tests, build, then deploy `dist/` to GitHub Pages. A red suite blocks the deploy.

## Layout

| Folder | Responsibility |
|---|---|
| `src/shell/` | The app around the tools: `boot.ts` (load, render the route, debounced saving, tab sync, legacy imports), `router.ts`, `types.ts` (the tool contract), `whole.ts` (the stored state, normalization, export/import), `db.ts`/`persist.ts` (IndexedDB, localStorage fallback), `legacy.ts` (one-time takeover from old apps), `practice.ts` (practice time), `bar.ts` (the floating tool bar: a slot per tool, one panel above, collapsed pill; knows no tool) + `tracker.ts` (practice time, stopwatch and timer as its slots) + `tuner.ts` (the tuner's slot; listens only while its panel is open) + `recorder.ts` (one take of the guitar input, in memory only; built once in `boot.ts` so it outlives a new bar), `practice-stats.ts` (figures, streak, week, year, tool colours), pages `home.ts` (start), and Allgemein (`general.ts` head and tabs): `practice-page.ts` (`#/zeit`), `log-page.ts` (`#/log`), `guitar-page.ts` (`#/gitarre`, with `calibration.ts`: connection, noise floor, delay, click bleed, A4 in `shared.settings.calibration`), `data-page.ts` (`#/daten`); `license.test.ts`; and `i18n.ts`, `theme.ts`, `logo.ts` |
| `src/shared/` | What shell and tools both use: `styles.css` (all design tokens, tool colours `--tool-1…6`), `icons.ts`, `fmt.ts`, `note-names.ts` (spelling of note names, set with the language), `instrument.ts`, `fretboard.ts`, `gate-meter.ts`, `stepper.ts` (the joined −/value/+ control with quick list and slider), `clicks/engine.ts` (look-ahead scheduling on the `AudioContext` clock and one click voice; the metronome, the Vibrato click and Notes' drill run on it), `clicks/clock.ts` (`ctxToPerfMs`: AudioContext time to `performance.now()` time, for Notes' drill and the Timing Coach), `audio/` (guitar input: `input.ts`, `hub.ts` the shared input, `capture.ts` gapless chunks for measuring, `open-saved.ts`, `pitch.ts` (pitchy, the default since the Helix comparison, and YIN, chosen on the guitar page), `note-tracker.ts` (keeps a ringing note's octave when the detector jumps to an overtone), `tuning.ts` (the bar's tuner: unrounded, averaged deviation and the strobe's speed), `take.ts` (the recorder's take: 16-bit chunks, peaks for its band, the WAV), `test-signals.ts`, `deps.ts`), and `measure/` (the measuring layer from the Vibrato Coach: `engine.ts` on the shared input, pitchy `tracker.ts`, `analysis.ts` vibrato/bend/contour, `timing.ts` latency and bleed, `clicks.ts`, `params.ts` with the source of every value, verification `cases.ts`, and `ui/` the input row and the live curve) |
| `src/tools/notes/` | Inlay Notes (formerly NoteLearner): `tool.ts` (the tool object), `data.ts` (its stored part), `styles.css` (its own page pieces), `legacy.ts`/`legacy-db.ts` (reading NoteLearner's data), `core/`, `drill/`, `audio/` (answers and the answer voice), `ui/` |
| `src/tools/vibrato/` | Inlay Vibrato Coach: `tool.ts`, `data.ts` (settings as a value, runs as rows in `vibrato.attempts`), `exercises/` (config, grading, trends), `ui/`, `styles.css` (its own page pieces) |
| `src/tools/bends/` | Inlay Bend Coach: one measuring page (`ui/measure.ts`, `measureBend`); stores only the target, the table lasts for the session |
| `src/tools/metronome/` | Inlay Metronome: `core/logic.ts` (patterns, ramp and practice maths, ported from the old app with its tests), `core/player.ts` (playback on the click engine: count-in, ramp, practice phases), `data.ts` (settings as one value), `legacy.ts` (reads the old `guitarMetronomeSettings` once), `ui/page.ts` (one page for the areas metronom, ramp, practice; stops when the page is left), `styles.css` |
| `src/tools/timing/` | Inlay Timing Coach: `core/plan.ts` (the Grundbeat and the pause series P1–P5 as bars, a round as beats in ms), `core/score.ts` (strokes to beats, in pauses following the player's own time; the Grundbeat's reference; re-entries, tempo without click, passing), `core/strokes.ts` (strokes from the guitar's frames with the delay measurement's onset rule, or from the mouse or the keys), `data.ts` (settings as a value, rounds as rows in `timing.runs`), `ui/round.ts` (one round: nothing moves while the click is silent, the bar's times are covered with `quiet`), `ui/draw.ts` (raster and ruler as SVG), `ui/home.ts` |
| `src/entries/` | `toolkit.ts` and one per tool (`notes.ts`, `vibrato.ts`, `bends.ts`, `metronome.ts`): which tools a build boots |
| `public/` | Copied next to `index.html` (toolkit build only): `sw.js` (service worker, network first), `manifest.webmanifest`, `icons/*.png`. Registered by `src/shell/pwa.ts` only on https/localhost |
| `scripts/` | `build.mjs`, `file-check.mjs`, `make-icons.mjs` (renders `public/icons/*.png` from the Inlay mark; run it after changing the mark) |

**The shell never imports a tool, and no tool imports another tool** (`src/shell/boundary.test.ts` checks both). What two tools need goes to `src/shared/`.

**One guitar input for all tools.** Pages open the input through `openShared` (`src/shared/audio/hub.ts`) and close their handle when they leave; the device stays open for 1.5 s, so moving between pages and tools does not reopen it. Another device id reopens it and tells the other holders (`onEnded`). Notes reads the analysers (`read`); the measuring layer subscribes to gapless chunks (`onChunk`, `setChannel`), and the recorder is only built once someone subscribes. Note detection (Notes) and the measuring layer (vibrato, bends) stay separate: only the input is shared. Channels are 1-based in the settings, 0-based in the audio code. Logic lives without DOM access where it can and is tested directly.

## Adding a tool

A tool is a folder `src/tools/<id>/` with a `Tool` object (`src/shell/types.ts`) and an entry in `src/entries/toolkit.ts` (plus its own entry and HTML file for a standalone build):

- `id` (lowercase letters; part of routes `#/<id>/<route>`, storage keys and practice areas `<id>.<area>`), `text()` (name, blurb, area names in the current language), `icon`, `routes` (`""` is the tool's start), `area(route)`.
- `data`: `defaults`, `normalize` (untrusted input, field by field), `serialize` (compact JSON), optional `growth`, and an `idb` adapter: values as `kv`, rows in its own stores (`stores`, `write` only what changed, `committed`, `forget`, `load`). A new row store needs `DB_VERSION` in `src/shell/db.ts` bumped.
- Optional: `summary` (one line on the start-page tile), `resume` (the route the tile and its key open, e.g. the metronome's last mode), `setLocale`, `onState`, `legacy` (read the data of the app the tool came from, once; only ever read it), `liftShared` (hand settings the tool stored itself before they became shared to the shell, e.g. Notes' guitar input).
- Pages get a `ToolCtx`: `shared` (settings incl. the guitar input, practice time), the tool's `state`, `save()`, `ping()` for practice time, `pauseTracking()`, `notice()`, `onHold(cb)`, `quiet(on)` (covers the bar's running times while the page measures timing, so no second ticks on screen), and `practiceView(el)`, which draws the tool's own practice time by area (its progress shows that, editing stays in Allgemein › Log).
- **A page that listens to the guitar or clicks registers `onHold`**: the tuner in the bar and the recorder while it plays call it with `true` when the first of them starts and `false` when the last ends. Meanwhile the page counts nothing (neither the note sounding at that moment nor the string still ringing afterwards, see `whenQuiet`) and stays silent.
- Language, design, note names, the guitar input and its calibration, practice time and backups belong to the shell (Allgemein); a tool does not store its own copies or pages for them.

## Conventions

- **Tests first.** Each behaviour change gets a failing test, then the fix. Shell tests use `src/shell/testing/` (a minimal test tool, an in-memory Storage, a shell page context). UI tests mount a page into happy-dom and drive it with real key events and clicks (`window.dispatchEvent(new KeyboardEvent("keydown", …))`). Notes pages get their context from `notesApp()` in `src/tools/notes/core/testutil.ts`. Audio and timing are faked:
  - Fake `AudioContext`: its `currentTime` is driven by the test, and `getOutputTimestamp` maps context seconds to ms.
  - Fake input whose `read()` returns `tone(hz)` or silence.
  - Fake `raf`, plus `vi.useFakeTimers()`.
  - See `src/tools/notes/ui/drill-guitar.test.ts` for the full harness. Use `seededRng` from `core/testutil.ts` for deterministic shuffles.
- **Every user-visible string goes through i18n** (`src/shell/i18n.ts`, and each tool's own, e.g. `src/tools/notes/ui/i18n.ts`) with both `de` and `en`. The `en` dictionary is typed against `de`, so a missing key fails tsc. The names "Inlay Sessions", the tool names and the claim are English in both languages for now. Note names go through `label(pc, pref)`, which respects the shared naming setting (English, German H/B, solfège).
- **Styling:** use the tokens in `:root` of `src/shared/styles.css`:
  - Spacing: `--space-*` on a 4 px grid.
  - Type and radius: `--fs-*`, `--radius-*`.
  - Colour: `--text/--text2/--muted`, `--accent`, `--ok/--bad`, `--line*`.
  - Light and dark are each authored explicitly (`[data-theme]` plus `prefers-color-scheme`); never invert one to get the other.
  - Chrome stays neutral graphite with one pearl-blue accent; colour belongs to the fretboard and data.
  - No gradients on chrome, glows, emoji or uppercase labels.
  - Icons come from `src/shared/icons.ts` (one stroke family).
- **Where CSS goes** (`src/shared/styles-scope.test.ts` checks it):
  - `src/shared/styles.css`: tokens, element styles and every general building block (cards incl. `.tool-lead`/`.tool-quiet`, the heard note `.heard` in the input rows (tuning itself: only the bar's tuner and the guitar page), `.head-spacer`, status mark `.st`, chips, popup, chart, multi-select, segmented switch, settings panel, details, number columns, scrolling tables) and the measuring layer. Look there before writing a component; reuse it instead of a tool's own copy.
  - `src/tools/<id>/styles.css`: only what that tool alone renders, every rule scoped to `[data-tool="<id>"]` (the shell sets it on `#app`), because every build bundles every tool's stylesheet. Imported by the tool's `tool.ts`.
  - Area colours are variables `--tool-<area>` in the tool's stylesheet; the shell's practice views read them, so no class per area.
- **New CSS** is appended near related rules. Global `button` styles are strong (height, background, inset shadow), so reset them explicitly for text-like buttons (see `.queue button`).
- **Comments** explain why, in one line. Code and comments are in English, and UI copy is in both languages.
- **No new dependencies** for things a few lines of code can do.
- **Persistence:**
  - Everything is one versioned `Whole` (`src/shell/whole.ts`): `shared` plus `tools[id]`. Untrusted input is normalized field by field; data of a tool that is not registered is kept.
  - Storage names: IndexedDB `inlay-sessions`, localStorage `inlay-sessions.v1`, tab channel `inlay-sessions`, caches `inlay-sessions-*`. Never silently drop progress: a corrupt localStorage save is backed up under `inlay-sessions.v1.corrupt-<ts>`.
  - **NoteLearner may still run on the same origin** (`marxd262.github.io`): its names (`notelearner`, `notelearner.v1`, `notelearner.probe`, channel `notelearner`, caches `notelearner-*`) are read once by the legacy import and never written.
  - Notes attempts are stored compactly as `[ts, ms, correct, flags]` and as rows in `notes.attempts`.

## Inlay Notes: domain notes that are easy to get wrong

Paths in this section are inside `src/tools/notes/`.

- **Strings are indexed 0 = low E (string 6) … 5 = high e (string 1).** UI labels use guitar numbering via `stringNumber()`.
- **Drill passes (steps 1–3)** go `6 5 4 3 2 1 2 3 4 5` (10 beats), and the next pass starts on 6 again, so no string is played twice in a row at the seam. Step 4 is `6→1` then `1→6` (12 beats, two notes); step 5 is one half pass per note, alternating direction. `cycleLen()` in `ui/drill.ts` must match `cycleStrings()` in `drill/sequence.ts`.
- **Card kinds vs directions:** `CardKind` is `pos2name | text2name | name2pos | zone | allnote`, but only `pos2name`/`name2pos` are a `Direction` with their own unlock list and target. `text2name` (the position in words) has its own statistics, unlocks with `pos2name` and uses its target, like `zone` follows `name2pos`. Use `unlockedIdsFor()` and `KEYBOARD_ONLY` instead of indexing by kind. Area cards (`zone`, and `allnote` = every place of a note on frets 0–12) share one `ZoneCard` shape and the `isArea()` check; both unlock when all their places are free in name → position. With the guitar, `allnote` goes string by string from low E, because pitch alone cannot tell strings apart and the same pitch lies on up to three strings there.
- **Daily check (`core/memory.ts`, `core/check.ts`):** FSRS-7 with the default weights of `ts-fsrs` 6.0.1, replayed from a card's attempts and never stored. Every answer of every mode counts; the grade comes from the time (wrong or ≥ 2 × target = Again, over the target = Hard, else Good). A card is due under 90 % recall or 30 days after its last answer. The check is finite: a run is the list of cards due at its start (`startRun`), a missed or too slow card repeats until it is known, and progress is read from the answers given since (`runState`), never counted separately. Change weights or formulas only together with new reference values printed by `ts-fsrs` itself (`memory.test.ts`). The result is cached by the `attempts` array, so never change that array in place.
- **Free practice (`#/notes/auswahl`, page mode `free`, `core/filter.ts`):** asks every card that fits `settings.filter` (notes, strings), locked or not. Its answers count like any other, but it unlocks nothing, and the daily check still asks unlocked cards only. The area is not called `frei`: that name and `--tool-frei` belong to the Vibrato Coach.
- **Cards (`ui/card-table.ts`, `core/piles.ts`):** the table draws piles and moves cards and knows no modes; `piles.ts` says on which pile a card lies, `session.ts` connects them. A card always stands at its final place in the layout and only its transform moves. The answer clock starts when the question can be read: after 35 % of the move (`READABLE`) for a question on the card, at once for `pos2name`, whose question is on the neck. Filed cards lie face down. `notesApp()` sets `cardMotion` to `"off"`; tests of the motion set it afterwards and use `fakeMotion()`.
- **Sound on answers:** `audio/guitar-voice.ts` renders the note of a place (calibrated Karplus-Strong string, tanh drive, eight biquads). Its numbers are measured on a real guitar recording (design doc `docs/notes/design/2026-12-01-ton-beim-antworten-design.md` §6) — do not retune them by ear without a new recording. `ui/voice.ts` plays one note at a time with 30 ms fades and stays silent without Web Audio. Karten plays only with keyboard input (a guitar's microphone would hear the speaker) and silences on the next question, pause, end and leaving.
- **Rounds:** a round is one shuffled set: 7 naturals (steps 1, 2, 5), the accidentals (step 3) or 9 pairs (step 4); `roundSize()` gives the size. The drill shows the current round as buttons (`DrillTimeline.round(i)`), and `jumpTo(item, fromBeat)` rewrites the future from a beat on.
- **Guitar answers:**
  - Only plucks count, not sustained notes. A pluck is a rise over the gate (armed only after the level was ≥ 6 dB below it) or a jump ≥ 12 dB.
  - The input ignores the first 300 ms after opening (`WARMUP_MS`), and an answer window of 150 ms (`WINDOW_MS`) prefers notes that would be accepted, so a ringing previous note or a brushed neighbour string does not count as a wrong answer.
  - The gate is user-configurable and defaults to `GATE_DB` (−50 dB).
- **Drill timing:** metronome beats are scheduled on the `AudioContext` clock, plucks arrive in `performance.now()` time. Convert with `ctxToPerfMs` (`src/shared/clicks/clock.ts`), which falls back when a fresh context reports `performanceTime === 0`. `BeatJudge` assigns a pluck to the nearest beat (half-open windows; ties go to the later beat) and waits `GRACE_MS` before declaring a beat "none".
- **Guitar vs keyboard times:** guitar answers are slower by nature. Stats keep the real time, but compare through `effectiveMs()`, which scales by the ratio of the keyboard target to the guitar target (`setGuitarScale`).
- **Audio devices:** `getUserMedia` is opened with echo cancellation, noise suppression and auto-gain off, and up to 32 channels with one analyser per channel (multi-channel USB interfaces such as the Line 6 Helix expose the guitar on one channel). The saved device is found again by id, then by label. Open the input before the user starts a drill so the level meter and tuner work beforehand.

## Verifying UI changes

Unit tests cover behaviour, so check layout in a real browser after visual changes: build, open `dist/index.html` (and the tool files), and try both themes.

For guitar input without a guitar, Chromium can play a WAV file as the microphone:

```
--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<plucked-note>.wav
```

Playwright with these flags works well for scripted checks.

## Working style expected here

- Make the smallest complete change; finish every caller, test and translation it touches.
- Ask before changing behaviour the user did not ask for; propose with a recommendation.
- Do not commit or push unless asked.
