# Karten-Stand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Karten (learn mode) the evaluation shows per direction the next card, progress to it, the cards that hold it up (why, how often they come, what each still needs), and names those cards on the fretboard without hovering.

**Architecture:** The numbers come from the existing `outlook()` (core) plus one new `drawShare()`. A new pure module `ui/stand.ts` turns them into HTML and fretboard marks; `session.ts` `renderEval` uses it in the learn branch only. The shared fretboard learns a visible `tag` and a `hot` emphasis.

**Tech Stack:** TypeScript strict, Vitest + happy-dom, plain DOM/template strings.

**Spec:** `docs/superpowers/specs/2026-12-15-karten-stand-design.md` (German). Prototype for look and copy: `.superpowers/prototypes/karten-stand/main.ts` and `proto.css` (git-ignored, read it, do not import it).

## Global Constraints

- Only the learn mode's evaluation changes; check, weak, the home page, the unlock rule (`core/unlock.ts`) and the selection weights (`core/select.ts`) stay as they are.
- Every user-visible string in `src/tools/notes/ui/i18n.ts`, `de` and `en` (en is typed against de).
- CSS: tokens only; Notes' rules in `src/tools/notes/styles.css` scoped to `[data-tool="notes"]`; the fretboard's rules in `src/shared/styles.css` next to `.fretboard .mark.ring`.
- Comments: English, one line, the why.
- Run Vitest from `C:/dev/...` (uppercase drive letter).
- Do not commit unless the user asks (AGENTS.md); "Commit" steps below are skipped unless the user said so.

## Review Focus

1. Paused while a card is asked: its row and its fretboard tag show "?", never its note (the stand must not give the answer away on resume).
2. Only one direction active (card types just Bild → Name): one block, no switch entry for the inactive direction, no crash.
3. Everything unlocked and seated: no "next card", no blocker list, "Alle N Karten sitzen." instead; the bar has no dashed field.
4. Name → Bild: the card covers frets 0 and 12 on one string; the bar counts it once and both positions on the board carry the tag.
5. More than six blockers (the start): six rows plus "… und N weitere".

---

### Task 1: Estimate with never-asked cards, and the draw share

**Files:**
- Modify: `src/tools/notes/core/outlook.ts` (`neededAnswers`, new `drawShare`)
- Test: `src/tools/notes/core/outlook.test.ts`

**Interfaces:**
- Produces: `neededAnswers(s, targetMs)` returns `MIN_ATTEMPTS_SEATED` (3) when `s` is undefined or has no attempts; otherwise unchanged (null when the pace of the last correct answers is not below the target, including only wrong answers).
- Produces: `drawShare(ids: string[], poolWeights: { id: string; w: number }[]): number` — the summed weight of `ids` over the summed weight of the pool, 0 when the pool weighs nothing.

- [ ] **Step 1: Change and add tests**

```ts
// in describe("neededAnswers"): replace "is null without attempts"
it("a card never asked needs its three answers", () => expect(neededAnswers(undefined, 3000)).toBe(3));
it("only wrong answers: not foreseeable", () => expect(neededAnswers(run([at(1000, false)]), 3000)).toBeNull());
// in describe("outlook"): replace "start state: nothing foreseeable yet"
it("start state: three answers for every card", () => {
  const o = outlook(inst, "pos2name", idx, () => undefined, 3000, weights);
  expect(o).toMatchObject({ unlocked: 12, total: 78, answers: 36 }); // 12 × 3 / (12/12)
  expect(o.missing.every((m) => m.needed === 3)).toBe(true);
});
describe("drawShare", () => {
  it("is the share of the pool weight", () => expect(drawShare(["a"], [{ id: "a", w: 3 }, { id: "b", w: 1 }])).toBe(0.75));
  it("is 0 for an empty pool", () => expect(drawShare(["a"], [])).toBe(0));
});
```

- [ ] **Step 2: Run** `npx vitest run src/tools/notes/core/outlook.test.ts` — Expected: the new and changed tests FAIL.
- [ ] **Step 3: Implement** both in `core/outlook.ts`.
- [ ] **Step 4: Run** the same command — Expected: PASS. Then `npx vitest run src/tools/notes` — `eval.test.ts` may now fail on "Voraussichtlich" wording only if the estimate text changed; it is rewritten in Task 4.

### Task 2: Visible tags on the fretboard

**Files:**
- Modify: `src/shared/fretboard.ts` (`Mark`, the marks loop)
- Modify: `src/shared/styles.css` (after `.fretboard .mark.ring`)
- Create: `src/shared/fretboard.test.ts`

**Interfaces:**
- Produces: `Mark.tag?: string` — drawn as `<text class="mark-tag">` centred on the mark, after its circle; the circle gets class `tagged`. `Mark.hot?: boolean` — the circle gets class `hot`. `label` stays the tooltip.

- [ ] **Step 1: Write the failing test** (`// @vitest-environment happy-dom`)

```ts
it("writes a tag on its mark and marks the circle", () => {
  const svg = renderFretboard(GUITAR_6_STD, { marks: [{ string: 0, fret: 3, kind: "heat", tag: "G", hot: true }] });
  const c = svg.querySelector("circle.mark")!;
  expect(c.classList.contains("tagged")).toBe(true);
  expect(c.classList.contains("hot")).toBe(true);
  const t = svg.querySelector("text.mark-tag")!;
  expect(t.textContent).toBe("G");
  expect(t.getAttribute("x")).toBe(c.getAttribute("cx"));
});
it("no tag, no text", () => {
  expect(renderFretboard(GUITAR_6_STD, { marks: [{ string: 0, fret: 3, kind: "heat" }] }).querySelector("text.mark-tag")).toBeNull();
});
```

- [ ] **Step 2: Run** `npx vitest run src/shared/fretboard.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Text `y` = circle `cy` + 4 (like `.cell-label`'s +5 for its size). CSS: `.fretboard .mark.tagged` solid light stroke (2.5) on the wood in both designs, `.fretboard .mark.hot` stroke 4.5, `.fretboard .mark-tag` dark fill, `--fs-xs`-sized mono, weight 600, `text-anchor: middle`, `pointer-events: none` (the circle under it keeps its hover popup). Values as in the prototype's `.sp-blocker`/`.sp-mark`.
- [ ] **Step 4: Run** — Expected: PASS; `npx vitest run src/shared` stays green (the scope test included).

### Task 3: The stand block as pure functions

**Files:**
- Create: `src/tools/notes/ui/stand.ts`
- Modify: `src/tools/notes/ui/i18n.ts` (new `stand` section in `de` and `en`; remove `session.nextPos`, `missingHead`, `allSolid`, `whenUnknown`, `whenNext`, `whenIn` once Task 4 no longer uses them)
- Modify: `src/tools/notes/styles.css` (the stand's rules, scoped; drop `.outlook*` rules only if nothing uses them after Task 4 — zones/allnote still do)
- Test: `src/tools/notes/ui/stand.test.ts`

**Interfaces:**
- Consumes: `outlook`, `drawShare`, `neededAnswers` (Task 1); `Mark.tag`, `Mark.hot` (Task 2); `heat`, `UNSEEN`, `heatMarks` from `ui/heat.ts`; `cardTimeMs`, `confidence`, `recentErrors`, `MIN_ATTEMPTS_SEATED` from `core/stats.ts`.
- Produces:
  ```ts
  export type StandIn = {
    inst: Instrument; dir: Direction; unlocked: number[]; statsOf: StatsOf; targetMs: number;
    weights: { id: string; w: number }[]; byId: Map<string, Card>;
    hidden: string | null; // the asked card while paused: "?" instead of its note
  };
  export function standHtml(x: StandIn): string;            // one <section class="stand-dir" data-stand-dir="<dir>">
  export function standMarks(x: StandIn, hot: string | null): Mark[]; // heatMarks(dir) + tags on blockers + ring on next
  export const MAX_ROWS = 6;
  ```

Content of `standHtml`, copy from the spec ("Vom Nutzer entschieden") and the prototype's `dirHtml`/`rowHtml`:
- `h2`: direction name, then muted "`unlocked` / `total` frei · Ziel `secs(target,1)`".
- If `next`: "Nächste Karte: **Saite k · Bund f · Note**" (open string: "leere Saite k").
- Bar `.stand-bar` with one `<i>` per unlocked **card id** (deduplicated: name → position maps frets 0 and 12 to one card), class `sits` or `open`, `--c` = heat colour (UNSEEN without answers), each with `data-card`; then `<i class="next">` if there is a next card.
- Count line: "**s von n sitzen** · m fehlt/fehlen noch · when", when = "Alles freigeschaltet" (no next) / "kommt mit der nächsten Antwort" (nothing missing) / "noch nicht absehbar" (answers null) / "voraussichtlich in ca. N Antworten".
- Nothing missing: "Alle n Karten sitzen." Else `h3`: "Diese Karte bremst – sie kommt …" / "Diese m bremsen – sie kommen …", tail "in etwa X von 10 Ziehungen" with X = round(drawShare × 10) ≥ 1, else "zurzeit selten dran".
- `ul.stand-rows`, first `MAX_ROWS` of `missing` (already weakest first), then `<li class="stand-more">` with the existing `tr.session.more(n)`. Row `<li data-card>`: position, note (or "?" when `hidden`), time track (0 … 2 × target, target line at 50 %, fill in heat colour, "–" without answers), reason parts joined by " · " ("noch nie gefragt" | "erst n von 3 Antworten"; "zu langsam" when the smoothed time is over the target; "n Fehler zuletzt" when `recentErrors` > 0), need ("noch ca. N Antwort/Antworten", or "nicht absehbar" with a `title` saying the recent correct answers are slower than the target).

`standMarks`: `heatMarks(inst, dir, state-equivalent)` needs an `AppState`; pass what it needs or build the marks from `unlockOrder` the same way — implementer's choice, but colours must equal `heatMarks`'. Blockers get `tag` = note (or "?" when hidden) and `hot` when their id equals `hot`; the next position gets `ring: true, locked: false, color: "transparent"` so the ring is full size.

- [ ] **Step 1: Write the failing tests** (pure: build an `AppState` with `defaultState()`, unlock with `getUnlocked`, give answers with `recordAttempt`):

```ts
it("names the next card and counts who sits", () => {
  // 12 start cards of pos2name, 9 seated (3 fast answers), 3 not
  const html = standHtml(x);
  expect(html).toContain("Nächste Karte:");
  expect(html).toContain("9 von 12 sitzen");
  expect(html).toContain("3 fehlen noch");
  expect(html).toMatch(/Diese 3 bremsen – sie kommen (in etwa \d+ von 10 Ziehungen|zurzeit selten dran)/);
});
it("one blocker: singular", () => { /* 11 seated */ expect(standHtml(x)).toContain("1 fehlt noch"); expect(standHtml(x)).toContain("Diese Karte bremst – sie kommt"); });
it("says why a card holds up", () => {
  // one card: answers [1.6 T ok, 1.4 T wrong]; one never asked
  expect(rowText(blocker)).toContain("erst 2 von 3 Antworten");
  expect(rowText(blocker)).toContain("zu langsam");
  expect(rowText(blocker)).toContain("1 Fehler zuletzt");
  expect(rowText(unseen)).toContain("noch nie gefragt");
  expect(rowText(unseen)).toContain("noch ca. 3 Antworten");
});
it("shows at most six rows", () => { /* start state, 12 missing */ expect(rows(x)).toHaveLength(6); expect(standHtml(x)).toContain("… und 6 weitere"); });
it("all seated", () => { /* every unlocked card seated, nothing left to unlock is not needed */ expect(standHtml(x)).toContain("Alle 12 Karten sitzen."); });
it("name → position: one field per card", () => { expect(fields(xName2pos)).toBe(unlockedCardIds(inst, "name2pos", idx).size); });
it("hides the asked card's note", () => {
  const html = standHtml({ ...x, hidden: blockerId });
  expect(rowOf(html, blockerId).querySelector(".stand-note")!.textContent).toBe("?");
  expect(standMarks({ ...x, hidden: blockerId }, null).find((m) => m.cardId === blockerId)!.tag).toBe("?");
});
it("tags blockers and rings the next card", () => {
  const ms = standMarks(x, blockerId);
  expect(ms.filter((m) => m.tag).length).toBe(3);
  expect(ms.find((m) => m.cardId === blockerId)!.hot).toBe(true);
  expect(ms.filter((m) => m.ring)).toHaveLength(1);
});
```
(`rowText`, `rows`, `fields`, `rowOf` are small helpers in the test that parse the HTML into a `div`.)

- [ ] **Step 2: Run** `npx vitest run src/tools/notes/ui/stand.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `stand.ts`, the i18n keys (de as in the tests, en: "Next card:", "9 of 12 solid", "3 still missing", "These 3 hold you up – they come up in about 4 of 10 draws", "rarely right now", "never asked", "only 2 of 3 answers", "too slow", "1 recent error(s)", "about 3 more answers", "not foreseeable", "All 12 cards are solid.", "Everything unlocked", "comes with the next answer", "expected in about N answers"), and the CSS (prototype `proto.css` `.sp-*` rules renamed `.stand-*`, scoped, mobile rule at ≤ 640px).
- [ ] **Step 4: Run** — Expected: PASS; `npx tsc --noEmit -p .` clean.

### Task 4: The learn evaluation uses the stand

**Files:**
- Modify: `src/tools/notes/ui/session.ts` (`renderEval`, learn branch; the eval board)
- Modify: `src/tools/notes/ui/eval.test.ts`

**Interfaces:**
- Consumes: `standHtml`, `standMarks`, `StandIn` (Task 3).
- Session state: `let standBoard: Direction | null = null` (the switch's choice, reset on `end()`), `let standHot: string | null = null`.

Behaviour:
- Learn mode: for each `d` of `dirs()`, `standHtml({ …, hidden })` where `hidden` = `card.id` when `phase === "paused"` and the card was not answered (the pause-while-asking case; `pause()` already knows `answered`), else null. The zone and allnote sections stay as they are, after the direction blocks, inside the existing `.outlooks` wrapper or below it.
- The eval board: heading as today; an `.inseg` switch with one button per `dirs()` entry (`aria-pressed`), shown only in learn mode with ≥ 1 direction. Board direction = `standBoard ?? (the asked card's direction, text2name → its own board as today)`. For a direction board in learn mode use `standMarks(x, standHot)`; text2name keeps plain `heatMarks`. The popup on hover stays.
- `pointerover` on `[data-card]` inside the eval (rows and bar fields): set `standHot` and `standBoard` to that card's direction, redraw only the board (not the HTML, so the pointer target survives); `pointerleave` of the rows clears `standHot`.
- The old learn-branch markup (`nextPos`, `missingHead`, `allSolid`, `when*`) goes; delete those i18n keys if unused.
- `pause()` must re-render the eval (it shows "the last evaluation"): call `renderEval` again for the current card so `hidden` applies, or render with the stored kind.

- [ ] **Step 1: Rewrite and add tests in `eval.test.ts`**

```ts
// "waits for Space, shows Weiter button and evaluation": replace the old text checks
expect(ev.textContent).toContain("frei");
expect(ev.textContent).toContain("Nächste Karte:");
expect(ev.textContent).toMatch(/voraussichtlich in ca\. \d+ Antworten/);
expect(ev.querySelector(".stand-dir")).not.toBeNull();
expect(ev.querySelector("svg.fretboard text.mark-tag")).not.toBeNull();

it("one active direction: one block, one switch button", () => {
  const { root } = mount("learn"); // cardTypes ["pos2name"]
  key(" "); key("c"); vi.advanceTimersByTime(5000);
  expect(root.querySelectorAll(".stand-dir")).toHaveLength(1);
  expect(root.querySelectorAll("[data-eval] [data-stand-board]")).toHaveLength(1);
});
it("paused while asking: the asked card's note is hidden", () => {
  // answer once (eval exists), Space for the next card, then P: the asked card is a blocker in the start state
  // expect its row note and its tag to be "?"
});
it("hovering a row emphasises its place on the board", () => {
  const li = root.querySelector<HTMLElement>("[data-eval] .stand-rows li[data-card]")!;
  li.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
  expect(root.querySelector("[data-eval] svg.fretboard circle.mark.hot")).not.toBeNull();
});
it("weak mode keeps its list", () => { /* mount("weak"), answer: [data-eval] has no .stand-dir and still the "Schwächste Karten" heading */ });
```

- [ ] **Step 2: Run** `npx vitest run src/tools/notes/ui/eval.test.ts` — Expected: the new and rewritten tests FAIL.
- [ ] **Step 3: Implement** in `session.ts`.
- [ ] **Step 4: Run** `npm test` (whole suite), `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file` — Expected: all green, six files ok.
- [ ] **Step 5: Look at it** in `dist/index.html#/notes/karten` (Edge and Firefox, dark and light, 390 px): answer a few cards, pause, hover a row. No horizontal scroll at 390 px.

### Task 5: The stand before the start and on the progress page

**Files:** `src/tools/notes/ui/stand.ts` (new `poolWeights`), `src/tools/notes/ui/session.ts` (idle), `src/tools/notes/ui/progress.ts`; tests in `ui/stand.test.ts`, `ui/eval.test.ts`, `ui/progress.test.ts`.

**Interfaces:** `poolWeights(inst: Instrument, state: AppState, now?: number): { id: string; w: number }[]` — the unlocked cards of `state.settings.cardTypes` with `cardWeight` against `targetFor(card, targetMs)`.

- [ ] Tests first: learn mode idle shows `[data-eval] .stand-dir` without any key; Space hides it; Esc shows it again; weak mode idle keeps `[data-eval]` hidden. The progress page shows two `.stand-dir` and its boards carry `text.mark-tag` in the start state. `poolWeights` of the default state has one entry per unlocked card of the chosen types.
- [ ] Session: `renderStatus` renders the evaluation for `kinds()[0]` when learn and idle; the eval is visible in idle in learn mode.
- [ ] Progress: for pos2name and name2pos, `standHtml` replaces the h2 and `standMarks(x, null)` replaces `heatMarks`.
- [ ] `npm test`, tsc, build, check:file; look at both pages in Edge.
