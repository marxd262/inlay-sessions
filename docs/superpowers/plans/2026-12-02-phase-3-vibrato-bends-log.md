# SDD ledger — plan: C:/dev/git/inlay-sessions/docs/superpowers/plans/2026-12-02-phase-3-vibrato-bends.md
Pre-flight: T1 openShared/AudioInput.onChunk/setChannel/ctx → T2 engine adapter: consistent. T2 inputRow/engine/MeasureCtx → T4, T5: consistent. T3 shared.settings.calibration → T2 inputRow (reads calibration) — T2 precedes T3: ruling: T2 reads calibration with a local default until T3 adds the field. T5 measureBend consumes T2 contour/freeReference/bend: consistent.
Task 1: complete (commits 482c17a..9542fc1, tests: npx vitest run → 78 files, 672 passed)
Task 2: Ruling: threshold keeps Vibrato's signature threshold(floorRms) instead of the plan's threshold(ctx) — every Vibrato caller (free, calibration) passes a floor value; a ctx form would rewrite them all — cost if wrong: a one-line wrapper later.
Task 2: Ruling: measure UI texts live in shell i18n under `measure`, errors reuse `guitar.errors` (other is a function there) — shared already reads shell i18n (shared/fmt) — cost if wrong: none, texts move.
Task 2: Ruling: Click type moves into shared/measure/clicks.ts (was exercises/grade) — shared must not import a tool — T4's grade.ts imports it from there.
Task 2: Ruling: EngineState drops usesWorklet; the calibration page loses the "no AudioWorklet, timing less exact" hint — the capture builds lazily inside the shared input, so the flag is unknown at open — cost if wrong: browsers without AudioWorklet (practically none today) measure latency without the warning.
Task 2: complete (commits 9542fc1..5149acc, tests: npx vitest run → 81 files, 705 passed, 2 skipped)
Task 3: Ruling: the hub fires onEnded for the remaining holders when another device id replaces the open one (new test "switching the device tells the other holders theirs is gone") — the measuring engine keeps its handle across pages as in Vibrato; without this a device switch on the Notes side left it open on a closed device — cost if wrong: a holder that switches devices itself sees one "device lost" before its own reopen.
Task 3: Ruling: calibration measurements open the measuring input themselves (openSaved through the hub) instead of Vibrato's "start the input first" — the shell guitar page's own input belongs to the Notes-style tester; the hub keeps it one device — cost if wrong: none, one click less.
Task 3: Ruling: Vibrato's near-miss and tuning-tolerance fields stay out of the frame's calibration (they are Vibrato tool settings, T4) — the plan lists only connection, floor, latency, bleed, A4.
Task 3: complete (commits 5149acc..1b1e988, tests: npx vitest run → 82 files, 713 passed, 2 skipped)
Task 4: Ruling: TDD order slipped — tool.test, data.test and the not-calibrated test were written after the port and passed on first run; the boundary rule was proven by a deliberate cross-tool import (failed, reverted) — cost if wrong: a test that cannot fail; the final review should look at those three.
Task 4: Ruling: Vibrato's own CSS split: measuring-layer rules (curve, legend, mini tuner, latency strip, status marks, --near/--band) into shared/styles.css; page rules into tools/vibrato/styles.css (imported by tool.ts); global element rules (label, button:disabled, inputs, #app, tracker/facts/stats media) left out — they would restyle every page — cost if wrong: small visual differences on Vibrato pages.
Task 4: Ruling: Vibrato's core/practice.test.ts not moved — its practice module is replaced by the shell's (tested there).
Task 4: Ruling: start page drops language/design picks and the backup hint (both belong to the frame); theme.ts became ui/logo.ts (mark only).
Task 4: Ruling: unused Vibrato i18n keys (guitar.*, tabData/tabGuitar, backupHint …) stay for now — cost: a few KB in the bundle.
Task 4: complete (commits 1b1e988..68cbe78, tests: npx vitest run → 87 files, 746 passed, 2 skipped; check:file index, notes, vibrato ok)
Task 5: Ruling: a 120 c bend at target 300 shows step "½ Ton, +20 c", not the plan's "1 Ton −80 c" — the spec defines the step as the nearest semitone to the held height; the plan's example contradicted it — cost if wrong: one label rule.
Task 5: Ruling: measureBend returns null for a note without any pitch (no start note) — nothing to show; the page skips it.
Task 5: Ruling: synthetic test bends start after 120 ms of fretted note — the spec takes the start pitch from the first 100 ms; a bend that starts at the pick shifts that median (a bend rising >50 c within the first 100 ms is referenced to the wrong semitone; real playing usually holds the fretted note first) — cost if wrong: very fast bends straight off the pick show a wrong start note.
Task 5: Ruling: overshoot test uses an 80 ms settle; with the free-play window (1851 samples ≈ 39 ms at 48 kHz, sized for the low E) a 30 ms overshoot spike of 20 c reads ≈13 c, 50 ms ≈16 c — a measuring limit to tell the user, not a test detail. Hold spread bound 10 c (it includes the settling).
Task 5: Ruling: table rows built as DOM nodes instead of insertAdjacentHTML on tbody (happy-dom drops tr/td from such fragments; browsers accept both).
Task 5: Ruling: .stage/.head-row/table.freelog styles moved from vibrato/styles.css to shared (both tools use them).
Task 5: complete (commits 68cbe78..05570e0, tests: npx vitest run → 88 files, 752 passed, 2 skipped; check:file 4 files ok)
Task 6: Ruling: notes.html carries the pitchy/fft.js notice too — the frame's guitar page (in every build) calibrates with the measuring layer, so pitchy is in notes.html; the license test covers all four pages.
Task 6: Acceptance (headless Edge, file://, fake mic, scratchpad accept3.mjs): getUserMedia called once across Karten → Vibrato free → Bends; Karten heard the plucked note through the shared input (run 1: 2 answers stored; later runs: card asked E, heard A₃, waiting for "Misheard?" confirmation — by design); Vibrato free 3–4 rows (A3 5.5 Hz, 41 c for a 40 c signal); Bends measured the G3 whole-tone bend (284 ms, overshoot 0 c, hold ±4.9 c, released, landing ±0 c); no page errors; screenshots both themes. Found and fixed on the way: the Vibrato exercise strip had no styles (scoped .mode-uebungen .piece-strip), its progress card text named data and guitar.
Task 6: Finding for the user: a perfectly held synthetic bend reads hold ±4.9 c — Vibrato's bend() takes the spread from the reach (185 c) on, so the last approach to the target is in it; and every held note (also straight ones) becomes a "not reached" row in the Bend Coach.
Task 6: complete (commits 05570e0..2fb061a, tests: npx vitest run → 89 files, 756 passed, 2 skipped; check:file 4 ok; acceptance ok)
Final review: opus reviewer, verdict "with fixes" (1 Critical, 5 Important). All six entered the fix pass.
Final: fixed builds opened in any order miss stores (Critical) — db.test "builds opened in any order add the stores they miss" RED→GREEN, suite 766/766
Final: fixed measuring input never released — tool.test "free play gives the measuring input back", calibration.test "…leaving gives the input back", measure.test table test (closed after leave, auto-taken on return) RED→GREEN, suite 766/766
Final: fixed channel/device change on #/gitarre ignored by measuring — calibration.test "measuring follows a channel changed on the guitar page meanwhile" RED→GREEN, suite 766/766
Final: fixed concurrent opens (double device, doubled chunks) — hub.test "two opens at once share one device…", engine.test "two opens at once keep one subscription…" RED→GREEN, suite 766/766
Final: fixed shared CSS restyling Notes (.stage .big 88→28 px) — styles-scope.test (both cases fail on the old CSS) + boot.test "marks the page's tool on #app" RED→GREEN, suite 766/766; browser: Karten .stage .big 88px
Final: fixed near-miss margin without UI — tool.test "the exercise list sets the near-miss margin" RED→GREEN, suite 766/766
Final: Ruling: tuningTolCents gets no input — nothing reads it any more (the open-string tuner it served was Vibrato's guitar page; the frame's tuner uses its own tolerance) — cost if wrong: one more input later.
Final: Ruling: a connection of an older tab closes on another tab's upgrade (onversionchange) — otherwise the upgrade blocks the new tab at boot; the old tab's next save fails with the save banner — cost if wrong: a user with two tabs of different builds sees the banner once and reloads.
Final: Ruling: drawCurve returns without a 2D context — the auto-open made the rAF loop run in happy-dom; a browser that refuses a canvas context no longer throws every frame.
Final: Ruling (declined-to-judge items): every held straight note as a "not reached" Bend row and the ±4–5 c hold spread on a perfect bend go to the user as product questions; the dropped open-string tuning check stays out (not in the spec).
Final: minor (deferred): device loss shows no message on Vibrato/Bends pages (engine.onChange has no subscriber)
Final: minor (deferred): a failed worklet load is silent and never retried (capture.ts building stays true)
Final: minor (deferred): engine clamps an out-of-range saved channel to the last one, Notes resets to channel 1
Final: minor (deferred): measuring openSaved does not save the device it fell back to (Notes does)
Final: minor (deferred): the "not calibrated" Vibrato test passes on any #/gitarre link on the page
Final: minor (deferred): boot.test "an import that cannot be saved…" times out under load (pre-existing, also without these changes)

## Second review and robustness (after the CSS consolidation, auto-start, bend phases, A4, detector switch)
Final review 2: opus reviewer over main..phase-3, verdict "with fixes" (1 Critical, 6 Important).
Final: fixed import in a single-tool file wiped other tools' values (Critical) — db.test "an import in a file with fewer tools replaces only its own tools" RED→GREEN
Final: fixed bend NaN on a quick bend-and-release — measure.test "quick bends that only touch the target" RED→GREEN
Final: fixed overshoot +1000 ms without a release — measure.test "a bend held sharp without a release" RED→GREEN
Final: fixed silent switch to another input / saving the substitute — input-ui.test "the automatic start never switches…", "a click may fall back…" RED→GREEN
Final: fixed leaving while the input opens — input-ui.test "leaving while the input still opens…" (guard passed already; explicit gone check added)
Final: fixed hang behind an old tab blocking the upgrade — db.test "an old tab blocking the upgrade is reported" RED→GREEN; boot shows dbBlocked
Final: fixed Vibrato's .stand-meta .name/.kicker/.stand-goal leaking into shared (Notes tab labels 20 px since 68cbe78) — styles-scope.test RED→GREEN; all Notes pages pixel-identical to main (44 screenshots, main build vs now)
Final: fixed (minor) DB missing-store re-check loops; bleed window range-checked; orphan comment in pitch.ts
Final: Ruling: an import in a standalone file replaces only the shell's and its own tools' values; the other tools keep theirs (instead of a warning dialog) — cost if wrong: importing a full backup into notes.html does not restore Vibrato's runs (the toolkit file does)
Final: Ruling: the automatic start never probes other inputs (no mic indicator flash); a click looks the device up by name or falls back for the session without saving it
Robustness: src/shell/robustness.test.ts fuzzes a full backup (400 seeded variants; 3×2000 more checked once): found and fixed a crash of Vibrato's progress page, an endless day-by-day split of absurd practice phases (now capped at 24 h), Infinity after save for absurd Notes/practice times.
Robustness: two tabs (notes.html open, then index.html upgrading): the toolkit loads and upgrades; the old tab now says "updated in another tab, reload" and fails cleanly (was: misleading "storage full" text and an uncaught InvalidStateError).
Robustness: 320 fast page changes with the microphone: one device opening, no stream left open on a non-measuring page, heap +2.5 MB (practice entries), no errors. happy-dom retains memory per render; a real browser does not.
Robustness: the boot import test's flake was a late hashchange re-rendering the page after the import (test race, not the app).
Final: minor (fixed later): "released: no" when a bend is released to another note — measure.test "released to another note" RED→GREEN
Final: minor (fixed later): rise time included the attack when the fretted note starts sharp — measure.test "a fretted note that starts sharp" RED→GREEN
Final: Ruling: vibrato centred above the target counts as a too-long overshoot — it is held sharp, and the column says so — cost if wrong: one more rule
Final: minor (fixed later): bend results and input-row messages are announced (aria-live) — measure.test RED→GREEN
Final: minor (fixed later): leaving a measuring page no longer books a ping for the sounding note (bends, vibrato free) — measure.test RED→GREEN

Sweep 2026-12-02 (deferred minors re-checked against the code):
- done earlier: device loss shows "ended" in the input row (input-ui subscribes to engine.onChange); a failed worklet load falls back to the script processor; an out-of-range channel opens the first one, as in Notes; the boot import flake (wait after boot).
- Ruling: measuring openSaved does not save the device it fell back to — now the user's rule (the automatic start never switches devices; a click may fall back for the session without saving).
- strengthened: the "not calibrated" Vibrato test also checks that a calibrated input row has no such link.
