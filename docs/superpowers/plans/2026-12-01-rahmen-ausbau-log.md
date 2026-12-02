# SDD ledger — plan: C:/dev/git/inlay-sessions/docs/superpowers/plans/2026-12-01-rahmen-ausbau.md
Pre-flight: T3 (periodTotals/streak/yearCells/weekByTool/toolColor) → T4 zeit page, T6 home, T7 tool practice view: same names in plan. T2 shared.settings.input → T5 guitar page reads ctx.whole.shared.settings.input: consistent. T4 generalHead → T5 guitar page head: consistent. T1 shared/note-names setNaming → T5 test "German naming shows H": consistent. No conflicts.
Task 1: Ruling: Notes i18n keeps its now unused "fretboard" text for this task (the shared fretboard reads the shell one) — removal rides with T5 i18n move — cost if wrong: one dead key.
Task 1: complete (commits 2fd24c9..592eab2, tests: npx vitest run →              at least ~3.43s faster with isolate: false — reuses workers across files instead of one per file)
Task 2: Ruling: liftShared is generic (any missing shared key a tool supplies is taken; existing keys win) instead of input-only — same code size, works for Vibrato settings later — cost if wrong: none.
Task 2: Ruling: input normalization tests from Notes (gate.test, guitar-test.test) moved to src/shell/whole.test.ts — the setting moved — cost if wrong: none.
Task 2: complete (commits 592eab2..9a26034, tests: npx vitest run →              at least ~3.44s faster with isolate: false — reuses workers across files instead of one per file)
Task 3: complete (commits 9a26034..354625f, tests: npx vitest run →              at least ~3.38s faster with isolate: false — reuses workers across files instead of one per file)
Task 4: Ruling: log page day sums replace the stats row in the moved edit/delete tests (the log page has no stats) — same behaviour checked through the day header — cost if wrong: none.
Task 4: Ruling: the stats row is a shared helper statsRow() in practice-page.ts for Task 7 to reuse — cost if wrong: none.
Task 4: complete (commits 354625f..552c589, tests: npx vitest run →              at least ~3.80s faster with isolate: false — reuses workers across files instead of one per file)
Task 5: Ruling: removed the moved test "Karten and the test page share one gate setting" — Notes header.test "the gate set on the test page is the one Karten shows" checks the same through createGuitarPage — cost if wrong: none.
Task 5: Ruling: the guitar report header says "Inlay Sessions <version>" instead of "NoteLearner" — the page is the frame's now — cost if wrong: none.
Task 5: Ruling: GuitarDeps moved to src/shared/audio/deps.ts (Notes drill/session/guitar-input use it) — cost if wrong: none.
Task 5: complete (commits 552c589..0aa1cc2, tests: npx vitest run →              at least ~3.15s faster with isolate: false — reuses workers across files instead of one per file)
Task 6: Ruling: toolKeys moved to practice-view.ts (start page and practice-time page share it) — cost if wrong: none.
Task 6: Ruling: added a test for month names over the week a month starts in (spec asks for it; the plan had not placed it) — cost if wrong: none.
Task 6: Ruling: the year grid is fluid (53 columns of at least 6 px) and scrolls only when narrower than that; month row clipped so the last name does not create a scrollbar — found in screenshots — cost if wrong: the last month name may be cut.
Task 6: complete (commits 0aa1cc2..c5f04b0, tests: npx vitest run →              at least ~3.15s faster with isolate: false — reuses workers across files instead of one per file)
Task 7: complete (commits c5f04b0..49dd9d9, tests: npx vitest run →              at least ~3.67s faster with isolate: false — reuses workers across files instead of one per file)
Task 8: Ruling: area-only labels inside a tool's practice view (found in the screenshot) — test added RED→GREEN — cost if wrong: none.
Task 8: Ruling: browser acceptance by script (scratchpad accept.mjs, guitar-only.mjs): start page, Allgemein tabs, Notes progress, notes.html in both themes with 300 days of injected practice; guitar page with fake microphone detects A2 and the device shows on the start tile. In the long run the fake-mic detection failed 2 of 4 times; isolated it passed 3/3 on the new page and 3/3 on the old NoteLearner page — judged an environment effect, not a regression — cost if wrong: a real detection problem on first open would only show with a real device.
Task 8: Ruling: commit 2 of the task carries the area-label fix — the previous commit went in with that test red (command chain did not stop on failure); task-done had not recorded the task — cost if wrong: one red commit in history.
Task 8: complete (commits 49dd9d9..5f882d5, tests: npx vitest run →              at least ~3.26s faster with isolate: false — reuses workers across files instead of one per file)
Final: fixed I1 dead guitar help link in Karten/Drill — guitar-session.test + drill-guitar.test "#/gitarre" RED→GREEN, suite 662/662
Final: fixed I2 global [data-level] colours on the guitar page — home.test "level colours apply to the year only" RED→GREEN, suite 662/662
Final: fixed I3 unescaped device name on the start page — home.test "an imported device name is shown as text" RED→GREEN, suite 662/662
Final: Ruling: reviewer Minor 2 (absurd entry stalls perDay) not reproduced — an entry ending centuries ahead costs ~10^5 day steps (ms); the test "an absurd entry … is cut to the needed days" passed before any change and stays as a guard — cost if wrong: none.
Final: minor (deferred): legacy input only taken while the toolkit is fresh; a failed first save plus logged practice before the next start drops the old device choice
Final: minor (deferred): toolColor returns var(--tool-7) for a 7th tool (no fallback colour)
Final: minor (deferred): month names can overlap when column 0 and 1 both get one
Final: minor (deferred): Allgemein tile looks clickable (.tool hover/active), aria-keyshortcuts on a non-focusable element, month row not aria-hidden
Final: minor (deferred): Notes practice view: the area split sums all time under the "Last 30 days" heading without a label
Final: minor (deferred): src/shared/fretboard.ts imports the shell i18n (shared depends on shell); Notes guitar-input imports shell i18n
Final: minor (deferred): summer-time tests depend on the machine time zone (no TZ set for CI)
Final: minor (deferred): perDay runs twice per start-page render
Final: Ruling: declined-to-judge items (two versions side by side, reserved tool ids zeit/log/gitarre/daten, n+1 key beyond 9 tools, #/gitarre time now counted as shell) stand: outside phase scope or intended by the spec — cost if wrong: small, noted for later phases.
Final review: subagent (opus), verdict "With fixes"; all Important fixed.
Final: Ruling: user asked mid-run to replace the year with a three-month view with paging — done as 13 weeks (Mon–Sun), ‹ › by 13 weeks, back to the oldest entry, forward to today, a new render starts at the newest; spec note added — tests RED→GREEN (practice-stats "13 weeks, paged back", home "pages through the practice calendar", month names), suite 664/664 — cost if wrong: window length or paging rules differ from what the user pictured.

Sweep 2026-12-02 (deferred minors re-checked against the code):
- fixed: a 7th tool gets the neutral colour — practice-stats.test "unknown tool key" RED→GREEN
- fixed: month names no longer overlap (the first week names its month only when the second does not start one) — home.test RED→GREEN
- fixed: the Allgemein strip has no hover/press, its key sits on the practice-time link, the month row is aria-hidden — home.test, styles-scope.test RED→GREEN
- fixed: a tool's practice view splits only the last 30 days, as its heading says — practice-page.test RED→GREEN
- fixed: tests run in Europe/Berlin on every machine (vite.config.ts test.env), the summer-time test asserts a zone with summer time — RED under TZ=UTC → GREEN
- Ruling: legacy input only taken while fresh — left; first start only, done — cost if wrong: the old device choice is asked again.
- Ruling: shared/fretboard.ts and Notes' guitar-input import the shell i18n — left; layering only, no effect for the user — cost if wrong: a refactor when shared must build without the shell.
- Ruling: perDay twice per start-page render — left; 20 000 entries stay under 300 ms (practice-stats.test) — cost if wrong: none measurable.
