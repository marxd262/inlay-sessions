# Notes: Freies Üben Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A new mode in Inlay Notes, "Freies Üben", asks every card that matches a filter of notes and strings, locked or not; answers count, nothing is unlocked.

**Architecture:** A fourth mode `"free"` of the existing `sessionPage`. Its pool comes from a new pure module `core/filter.ts` instead of the unlock list, at the one place where the page asks "which cards of this kind may be asked". The filter box is its own small module `ui/filter-box.ts`; the choice is stored in Notes' settings.

**Tech Stack:** TypeScript strict, Vitest + happy-dom, plain DOM/template strings.

**Spec:** `docs/superpowers/specs/2026-12-26-notes-freies-ueben-design.md` (German)

## Global Constraints

- Karten, Schwachstellen and Täglicher Check behave as before; `core/unlock.ts`, `core/select.ts` and `core/memory.ts` stay untouched.
- Route and practice area are `auswahl`, never `frei` (`--tool-frei` belongs to the Vibrato Coach). The mode's name in code is `free`. Visible name: "Freies Üben" / "Free practice".
- Every user-visible string in `src/tools/notes/ui/i18n.ts`, `de` and `en`. Note names only through `label(pc, pref)`.
- CSS: tokens only; new rules in `src/tools/notes/styles.css`, scoped to `[data-tool="notes"]`.
- No new dependency. Comments: English, one line, the why.
- Run Vitest from `C:/dev/git/inlay-sessions` (uppercase drive letter).
- Do not commit unless the user asks (AGENTS.md). The commit steps below are skipped unless the user said so.

## Review Focus

1. Filter changed while a question is paused: Space asks a card of the new filter, not the old one (Task 2).
2. Paused while a card is asked: the list of weakest cards must not name it, or it gives the answer away (Task 2).
3. A filter that leaves a single card (one note, one string, one card type): the page keeps asking it and does not hang (Task 2).
4. Space right after clicking a filter button starts the question; it does not toggle that note again (Task 2).
5. Guitar input with only keyboard card types chosen: count and pool follow the fallback Name → Bild (Task 2).

---

### Task 1: The filter and its stored setting

**Files:**
- Create: `src/tools/notes/core/filter.ts`
- Modify: `src/tools/notes/core/store.ts` (`Settings`, `defaultState`, `normalizeState`)
- Test: create `src/tools/notes/core/filter.test.ts`; extend `src/tools/notes/core/store.test.ts`

**Interfaces:**
- Produces, from `core/filter.ts`:
  - `type CardFilter = { pcs: number[]; strings: number[] }` (pitch classes 0–11; string indices, 0 = low E; both sorted ascending, never empty)
  - `const ALL_PCS: number[]` (0–11) and `const ACCIDENTAL_PCS: number[]` (`[1, 3, 6, 8, 10]`); naturals are the existing `NATURAL_PCS` from `shared/instrument`
  - `fits(card: Card, f: CardFilter): boolean`: the note is chosen and every string the card needs is chosen (area cards: the string of each of their positions)
  - `fittingIds(inst: Instrument, kind: CardKind, f: CardFilter): Set<string>`
  - `toggled(list: number[], v: number): number[]`: a new sorted list; removing the last entry returns the list unchanged
- Produces, in `core/store.ts`: `Settings.filter: CardFilter`, default all 12 notes and all strings of `GUITAR_6_STD`

- [ ] **Step 1: Write the failing tests**

```ts
// filter.test.ts
const inst = GUITAR_6_STD;
const all = { pcs: ALL_PCS, strings: [0, 1, 2, 3, 4, 5] };
const n = (kind: CardKind, f: CardFilter) => fittingIds(inst, kind, f).size;

it("everything chosen: every card of a kind, locked or not", () => {
  expect(CARD_KINDS.map((k) => n(k, all))).toEqual([78, 78, 72, 60, 12]);
});
it("naturals on strings 6 and 5", () => {
  const f = { pcs: NATURAL_PCS, strings: [0, 1] };
  expect([n("pos2name", f), n("name2pos", f)]).toEqual([16, 14]);
});
it("one accidental on one string: only its places", () => {
  expect([...fittingIds(inst, "pos2name", { pcs: [6], strings: [0] })]).toEqual(["gtr6-std:pos2name:0:2"]);
});
it("area cards need every string they lie on", () => {
  const f = { pcs: ALL_PCS, strings: [0, 1, 2, 3, 4] };
  expect([n("zone", f), n("allnote", f)]).toEqual([40, 0]);
  expect(n("zone", { pcs: ALL_PCS, strings: [0] })).toBe(0);
});
it("toggled adds in order, removes, keeps the last one and leaves its input alone", () => {
  const list = [0, 4];
  expect(toggled(list, 2)).toEqual([0, 2, 4]);
  expect(toggled(list, 4)).toEqual([0]);
  expect(toggled([4], 4)).toEqual([4]);
  expect(list).toEqual([0, 4]);
});

// store.test.ts
describe("the filter of the free practice", () => {
  const back = (filter: unknown) => {
    const raw = JSON.parse(serialize(defaultState()));
    raw.settings.filter = filter;
    return (normalizeState(raw) as AppState).settings.filter;
  };
  const all = { pcs: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], strings: [0, 1, 2, 3, 4, 5] };
  it("starts with everything, also for a save from before it existed", () => {
    expect(defaultState().settings.filter).toEqual(all);
    expect(back(undefined)).toEqual(all);
  });
  it("keeps a valid choice, sorted and without doubles or values that do not exist", () => {
    expect(back({ pcs: [7, 0, 7, 12, "3", -1], strings: [5, 0, 6] })).toEqual({ pcs: [0, 7], strings: [0, 5] });
  });
  it("falls back per field when nothing valid is left", () => {
    expect(back({ pcs: [], strings: [2] })).toEqual({ pcs: all.pcs, strings: [2] });
    expect(back({ pcs: "x", strings: [99] })).toEqual(all);
  });
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/tools/notes/core/filter.test.ts src/tools/notes/core/store.test.ts`
Expected: FAIL (`./filter` not found; `filter` undefined)

- [ ] **Step 3: Implement** `core/filter.ts` with the signatures above, and the setting in `core/store.ts`. Normalize by walking the default list and keeping what the raw array contains: that sorts, removes doubles and drops unknown values in one step.

- [ ] **Step 4: Run the tests and the type check**

Run: `npx vitest run src/tools/notes` and `npx tsc --noEmit -p .`
Expected: PASS, no type errors

- [ ] **Step 5: Commit** `feat(notes): a filter of notes and strings for the card pages`

---

### Task 2: The mode on the card page

**Files:**
- Create: `src/tools/notes/ui/filter-box.ts`
- Modify: `src/tools/notes/ui/session.ts`, `src/tools/notes/ui/heat.ts` (`heatMarks`), `src/tools/notes/core/piles.ts` (`PILES`), `src/tools/notes/ui/i18n.ts`, `src/tools/notes/styles.css`
- Test: create `src/tools/notes/ui/free.test.ts`; extend `ui/guitar-session.test.ts`, `ui/heat.test.ts`, `core/piles.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces
- Produces:
  - `sessionPage(mode: "learn" | "weak" | "check" | "free", deps?)`
  - `createFilterBox(inst: Instrument, settings: { filter: CardFilter }, onChange: () => void): { el: HTMLElement; count(n: number): void }`; it replaces `settings.filter` with a new object, redraws its buttons, then calls `onChange`
  - `heatMarks(inst, kind, state, locks = true)`: with `locks` false no mark is `locked`, and each has its real colour (`UNSEEN` when never answered)
  - `PILES.free = { left: ["loose"], right: ["solid"] }`
  - Markup: `[data-filter]` (the box), `[data-quick="all" | "naturals" | "accidentals"]`, `[data-pc="0…11"]`, `[data-strings-all]`, `[data-string="0…5"]`, `[data-filter-count]`

**Copy** (`i18n.ts`, de / en):

| Key | de | en |
|---|---|---|
| `session.titleFree` | Freies Üben | Free practice |
| `session.nothingMatches` | Zu dieser Auswahl gibt es keine Karte – wähle mehr Saiten oder einen weiteren Kartentyp | No card fits this choice – pick more strings or another card type |
| `filter.notes`, `filter.strings` | Töne, Saiten | Notes, Strings |
| `filter.all`, `filter.naturals`, `filter.accidentals` | Alle, Stammtöne, Halbtöne | All, Naturals, Accidentals |
| `filter.cards(n)` | 1 Karte / 30 Karten | 1 card / 30 cards |

- [ ] **Step 1: Write the failing tests** in `ui/free.test.ts`

```ts
const F = "gtr6-std:pos2name:0:1"; // F on the low E string: locked at the start
const G = "gtr6-std:pos2name:0:3";
const START = [0, 12].flatMap((f) => [0, 1, 2, 3, 4, 5].map((s) => `gtr6-std:pos2name:${s}:${f}`));
const seat = (st: AppState, id: string) =>
  void (st.cards[id] = { attempts: [1, 2, 3].map((ts) => ({ ts, ms: 500, correct: true })), total: 3, wrong: 0, firstSeen: 1 });

/** Free practice, Bild → Name, on the low E string with the given notes. */
function mount(pcs: number[], patch: (s: AppState) => void = () => {}) {
  const state = defaultState();
  state.settings.cardTypes = ["pos2name"];
  state.settings.filter = { pcs, strings: [0] };
  patch(state);
  const app = notesApp(state, { save: vi.fn(() => true) });
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  // a microphone that never answers: enough to look at the page with guitar chosen
  cleanup = sessionPage("free", { openInput: () => new Promise(() => {}), listInputs: async () => [], raf: () => 0, caf: () => {} })(root, app);
  const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  return { root, app, $, click: (sel: string) => $(sel).click(), count: (id: string) => state.cards[id]?.attempts.length ?? 0 };
}

describe("free practice", () => {
  it("asks a locked card and stores the answer, but unlocks nothing and stays out of the check", () => {
    // every free card sits: in Karten the next answer would unlock one
    const { app, count } = mount([5], (s) => START.forEach((id) => seat(s, id)));
    const before = structuredClone(app.state.unlocked);
    key(" ");
    key("f");
    expect(count(F)).toBe(1);
    expect(app.state.unlocked).toEqual(before);
    expect(checkCards(GUITAR_6_STD, app.state).map((c) => c.card.id)).not.toContain(F);
  });
  it("a single card is asked again and again", () => {
    const { count } = mount([5]);
    for (let i = 0; i < 3; i++) {
      key(" ");
      key("f");
    }
    expect(count(F)).toBe(3);
  });
  it("shows at most eight weakest cards and the board without locks; no unlock outlook, no pile of locked cards", () => {
    const { root, $ } = mount(ALL_PCS, (s) => (s.settings.filter.strings = [0, 1, 2, 3, 4, 5]));
    expect($("[data-eval]").hidden).toBe(true); // nothing to show before the first answer
    key(" ");
    key("c");
    expect(root.querySelectorAll("[data-eval] .outlook li")).toHaveLength(8);
    expect(root.querySelector(".stand-dir")).toBeNull();
    expect(root.querySelectorAll("[data-eval-board] .mark.heat")).toHaveLength(78);
    expect(root.querySelector("[data-eval-board] .mark.locked")).toBeNull();
    expect(root.querySelector('[data-pile="stock"]')).toBeNull();
  });
  it("paused while asking: the list does not name the asked card", () => {
    const { root } = mount([5, 7]);
    key(" ");
    key("c");
    key(" ");
    key("p");
    expect(root.querySelectorAll("[data-eval] .outlook li")).toHaveLength(1); // two cards, one of them asked
  });
});

describe("the filter box", () => {
  const pressed = (root: HTMLElement, sel: string) => [...root.querySelectorAll(`${sel}[aria-pressed="true"]`)].map((b) => b.textContent);
  it("shows the choice and how many cards fit; only this mode has it", () => {
    const { root, $ } = mount(NATURAL_PCS, (s) => {
      s.settings.cardTypes = ["pos2name", "name2pos"];
      s.settings.filter.strings = [0, 1];
    });
    expect($("[data-filter-count]").textContent).toBe("30 Karten");
    expect(pressed(root, "[data-quick]")).toEqual(["Stammtöne"]);
    expect(pressed(root, "[data-string]")).toEqual(["6", "5"]);
    expect($('[data-kind-count="pos2name"]').textContent).toBe(" (16/78)");
    cleanup?.();
    cleanup = sessionPage("learn")(root, notesApp());
    expect(root.querySelector("[data-filter]")).toBeNull();
  });
  it("a quick choice sets the notes, single ones change it, and it is saved", () => {
    const { root, app, click } = mount([5]);
    click('[data-quick="accidentals"]');
    expect(app.state.settings.filter.pcs).toEqual([1, 3, 6, 8, 10]);
    expect(pressed(root, "[data-quick]")).toEqual(["Halbtöne"]);
    click('[data-pc="0"]');
    expect(app.state.settings.filter.pcs).toEqual([0, 1, 3, 6, 8, 10]);
    expect(pressed(root, "[data-quick]")).toEqual([]);
    click("[data-strings-all]");
    expect(app.state.settings.filter.strings).toEqual([0, 1, 2, 3, 4, 5]);
    expect(app.save).toHaveBeenCalledTimes(3);
  });
  it("the last note and the last string cannot be switched off", () => {
    const { app, $, click } = mount([5]);
    expect([$<HTMLButtonElement>('[data-pc="5"]').disabled, $<HTMLButtonElement>('[data-string="0"]').disabled]).toEqual([true, true]);
    click('[data-pc="5"]');
    click('[data-string="0"]');
    expect(app.state.settings.filter).toEqual({ pcs: [5], strings: [0] });
  });
  it("a change during a question drops it unanswered and asks from the new choice", () => {
    const { click, count } = mount([5]);
    key(" ");
    click('[data-pc="7"]');
    click('[data-pc="5"]');
    key("g");
    expect([count(F), count(G)]).toEqual([0, 1]);
  });
  it("a card to be repeated after an error does not come back once it is filtered out", () => {
    const { app, click, count } = mount([5, 7]);
    key(" ");
    key("c"); // wrong for both
    const wrong = Object.keys(app.state.cards)[0];
    click(`[data-pc="${wrong === F ? 5 : 7}"]`);
    for (let i = 0; i < 5; i++) {
      key("c");
      key(" ");
    }
    expect(count(wrong)).toBe(1);
  });
  it("a change during a pause: Space asks from the new choice", () => {
    const { click, count } = mount([5]);
    key(" ");
    key("p");
    click('[data-pc="7"]');
    click('[data-pc="5"]');
    key(" ");
    key("g");
    expect([count(F), count(G)]).toEqual([0, 1]);
  });
  it("Space on a filter button just clicked starts the question instead of clicking it again", () => {
    const { app, $, click, count } = mount([5]);
    click('[data-pc="7"]');
    const space = new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true });
    $('[data-pc="7"]').dispatchEvent(space);
    expect(space.defaultPrevented).toBe(true);
    key("c");
    expect(count(F) + count(G)).toBe(1);
    expect(app.state.settings.filter.pcs).toEqual([5, 7]);
  });
  it("nothing fits: the page says what to change, also in the middle of a round", () => {
    const { $, click } = mount(ALL_PCS, (s) => {
      s.settings.cardTypes = ["allnote"];
      s.settings.filter.strings = [0, 1, 2, 3, 4, 5];
    });
    key(" ");
    click('[data-string="5"]');
    expect($("[data-filter-count]").textContent).toBe("0 Karten");
    expect($("[data-say]").textContent).toContain("Zu dieser Auswahl gibt es keine Karte");
    click('[data-string="5"]');
    expect($("[data-say]").textContent).toContain("zum Starten");
  });
  it("guitar with only keyboard types chosen: counts what is really asked", () => {
    const { $ } = mount(ALL_PCS, (s) => {
      s.settings.answerInput = "guitar";
      s.settings.filter.strings = [0, 1, 2, 3, 4, 5];
    });
    expect($("[data-filter-count]").textContent).toBe("72 Karten"); // the fallback Name → Bild
  });
});
```

In `guitar-session.test.ts`, widen `mount`'s mode type by `"free"` and add to "correcting a misheard answer":

```ts
it("free practice: a correction counts but unlocks nothing", async () => {
  const d = deps();
  const { root, app } = mount(d, (s) => {
    s.settings.filter = { pcs: [10], strings: [0] }; // A♯ on the low E string, fret 6: locked
    // the only free card sits: in Karten a right answer would unlock the next one
    s.cards["gtr6-std:name2pos:0:9"] = { attempts: [1, 2, 3].map((ts) => ({ ts, ms: 500, correct: true })), total: 3, wrong: 0, firstSeen: 1 };
  }, "free");
  await start();
  pluck(45);
  hit(root, 0, 6);
  expect(app.state.cards["gtr6-std:name2pos:0:10"].attempts[0]).toMatchObject({ correct: true, corrected: true });
  expect(app.state.unlocked[GUITAR_6_STD.id].name2pos).toEqual([idx(0, 5)]);
});
```

In `heat.test.ts`: a locked card with one right answer of 500 ms has `locked: true` and colour `LOCKED` by default, and `locked: false` and colour `heat(1)` with `heatMarks(inst, "pos2name", st, false)`; a locked card never answered then has `UNSEEN`. In `piles.test.ts`: add the `free` entry to the expected `PILES`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/tools/notes/ui/free.test.ts src/tools/notes/ui/guitar-session.test.ts src/tools/notes/ui/heat.test.ts src/tools/notes/core/piles.test.ts`
Expected: FAIL (no filter box, wrong pool); the existing guitar tests stay green

- [ ] **Step 3: `heatMarks`, `PILES` and the texts** as given above.

- [ ] **Step 4: `ui/filter-box.ts`.** Two rows as in the spec's sketch: `inseg` for the note quick choice, then twelve note buttons (natural: `label(pc, "sharp")`; accidental: sharp and flat joined with `/`, like the name buttons in `session.ts`); "Alle" and strings 6 … 1 (index 0 … 5, `aria-label` from `tr.string`), the count at the right. Each row is a `role="group"` with its label; every button carries `aria-pressed`. A quick choice is pressed only when the selection equals it exactly. The only selected note or string is `disabled`, like the last card type.

- [ ] **Step 5: `ui/session.ts`.** Six places:
  1. Mode type and title (`tr.session.titleFree`).
  2. Rename the helper `unlockedIds` to `askableIds`: in `free` it returns `fittingIds(inst, k, settings.filter)`, otherwise `unlockedIdsFor(…)` as today. Pool, forced repeats and the counts in the card-type menu already go through it.
  3. Put the filter box between `[data-head]` and `[data-stage]`, in `free` only. Its `onChange`: save, `renderStatus()`; when paused, drop the asked card (`card = undefined`, `table.clear()`); then `nextQuestion()` while asking or in feedback, else `renderStage()`.
  4. `renderStatus()` also sets the box's count to `pool().length`.
  5. `sayHtml()`: with an empty pool, `free` says `nothingMatches`.
  6. `renderEval()`'s last branch: in `free`, `weakPool` of the pool without the `hidden` card, at most 8. `drawEvalBoard()` calls `heatMarks` with `locks` false in `free`.

- [ ] **Step 6: Styles** in `src/tools/notes/styles.css`. Rows wrap (`flex-wrap`), so a phone never scrolls sideways. Note and string buttons: 32 px high; selected `--raised` background, `--text`, border `--accent`; not selected transparent background, `--muted`, border `--line`. No pearl on them: twelve lit buttons would be louder than the cards. The count sits at the right (`margin-left: auto`), `--text2`, tabular figures.

- [ ] **Step 7: Run the tests and the type check**

Run: `npx vitest run src/tools/notes src/shared/styles-scope.test.ts` and `npx tsc --noEmit -p .`
Expected: PASS, no type errors

- [ ] **Step 8: Commit** `feat(notes): free practice asks what the filter chooses, locked or not`

---

### Task 3: Route, tile, practice time and docs

**Files:**
- Modify: `src/tools/notes/tool.ts` (`AREAS`, `routes`), `src/tools/notes/core/tools.ts`, `src/tools/notes/ui/home.ts`, `src/tools/notes/ui/i18n.ts`, `src/tools/notes/styles.css` (area colour), `src/shared/styles.css:676-677`, `src/shared/styles-scope.test.ts` (`GENERAL`), `README.md`, `AGENTS.md`
- Test: `src/tools/notes/tool.test.ts`, `src/tools/notes/ui/ui.test.ts`, `src/tools/notes/ui/home-pieces.test.ts`

**Interfaces:**
- Consumes: `sessionPage("free")`, `fittingIds`, `Settings.filter`
- Produces: route `#/notes/auswahl`, practice area `notes.auswahl`

**Copy:**

| Key | de | en |
|---|---|---|
| `home.tools.auswahl` | Freies Üben; Töne und Saiten selbst wählen, auch was noch gesperrt ist | Free practice; Choose the notes and strings yourself, including what is still locked |
| `home.meta.auswahl(n)` | 1 Karte gewählt / 150 Karten gewählt | 1 card selected / 150 cards selected |
| `tracker.tools.auswahl` | Freies Üben | Free practice |

- [ ] **Step 1: Change the tests**

```ts
// tool.test.ts, "names its routes and practice areas"
expect(Object.keys(notesTool.routes).sort()).toEqual(["", "auswahl", "check", "drill", "fortschritt", "fortschritt/zeit", "karten", "weak"]);
expect(notesTool.area("auswahl")).toBe("auswahl");
expect(notesTool.text().areas).toMatchObject({ auswahl: "Freies Üben" });

// ui.test.ts: six links and keys
"#/notes/karten", "#/notes/drill", "#/notes/weak", "#/notes/check", "#/notes/auswahl", "#/notes/fortschritt"
expect([...root.querySelectorAll(".tool .kbd")].map((k) => k.textContent)).toEqual(["1", "2", "3", "4", "5", "6"]);
// key "5" opens #/notes/auswahl, key "6" opens #/notes/fortschritt

// home-pieces.test.ts: pieces toHaveLength(6), and
it("the free practice's tile counts the chosen cards, locked ones too", () => {
  const piece = (patch: (s: AppState) => void = () => {}) => {
    const st = defaultState();
    patch(st);
    const root = document.createElement("div");
    homePage(root, notesApp(st));
    return root.querySelector(".mode-auswahl .tool-piece")!.textContent;
  };
  expect(piece()).toBe("150 Karten gewählt");
  expect(piece((s) => {
    s.settings.cardTypes = ["pos2name"];
    s.settings.filter = { pcs: [5], strings: [0] };
  })).toBe("1 Karte gewählt");
  expect(piece((s) => (s.settings.answerInput = "guitar"))).toBe("72 Karten gewählt");
});
```

Rename the titles that say "5 tool links" and "keys 1–5". Remove `".tools.five"` from `GENERAL`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/tools/notes/tool.test.ts src/tools/notes/ui/ui.test.ts src/tools/notes/ui/home-pieces.test.ts`
Expected: FAIL (route and tile missing)

- [ ] **Step 3: Register the mode.** Route `auswahl: sessionPage("free")`; `"auswahl"` in `AREAS`, and in `Tool`/`TOOLS` before `"other"`; in `TOOL_ROUTES` before `"fortschritt"`. The tile's count uses `askedKinds(settings)`, like the page. Icon: a funnel in the tile icons' stroke family (`M3.5 4.5h13l-5 6v5l-3 1.5v-6.5z`). Colour: `--tool-auswahl: var(--tool-5)`, which has a value for light and for dark.

- [ ] **Step 4: Tile grid.** The nav uses `tools list` (three equal columns from 1000 px, two from 640 px) instead of `tools five`; delete the two `.tools.five` rules in `src/shared/styles.css`. `tool-lead` stays on Karten.

- [ ] **Step 5: Docs.** README: name the free practice in the Inlay Notes line. AGENTS.md, Notes section, one bullet: mode `free` (`#/notes/auswahl`, `core/filter.ts`) asks every card that fits `settings.filter`, locked or not; answers count, nothing is unlocked, and the check keeps to unlocked cards; the area is not called `frei` because `--tool-frei` is Vibrato's.

- [ ] **Step 6: Run everything**

Run: `npm test`, `npx tsc --noEmit -p .`, `npm run build`, `npm run check:file`
Expected: all green; `ok` for all six files

- [ ] **Step 7: Look at it in a real browser** with the built `dist/notes.html`, light and dark, at 1280 px and 390 px wide: start page (six tiles, no gap in the grid), filter box with everything chosen and with one note, a question, the evaluation with its heatmap, the "nothing fits" text. Nothing scrolls sideways. If the box pushes the fretboard out of view at 1280 × 800 while a question runs, report it with a screenshot instead of redesigning the box: the spec wants it always visible.

- [ ] **Step 8: Commit** `feat(notes): Freies Üben on the start page, with its own practice time`
