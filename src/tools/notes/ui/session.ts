import { buildCards, type Card, CARD_KINDS, isArea, KEYBOARD_ONLY, type CardKind, type Direction, type Position, targetFor, unlockOrder, type ZoneCard } from "../core/cards";
import { textPrompt } from "./text-prompt";
import { createVoice, type Voice } from "./voice";
import { type InputState, parseKey } from "../core/input";
import { INSTRUMENTS, isNatural, pitchClass, stringNumber } from "../../../shared/instrument";
import { checkCards, dueCards, nextDue, type RunCard, runState, startRun } from "../core/check";
import { CAP_DAYS, dueAt, dueByCap, memoryOf, recallAt } from "../core/memory";
import { cardWeight, gapFor, Selector, weakPool } from "../core/select";
import { confidence, isSeated, MAX_MS, MAX_MS_PER_PLACE, recordAttempt, setGuitarScale } from "../core/stats";
import type { GuitarAnswer } from "../audio/guitar-answers";
import { openShared } from "../../../shared/audio/hub";
import { listInputs } from "../../../shared/audio/input";
import { positionsFor } from "../../../shared/audio/pitch";
import type { GuitarDeps } from "../../../shared/audio/deps";
import { fittingIds } from "../core/filter";
import { checkPile, learnPile, type PileId, PILES } from "../core/piles";
import { askedKinds, CARD_MOTION, type CardMotion, getUnlocked } from "../core/store";
import { applyTargetChange, tryUnlock, unlockedIdsFor } from "../core/unlock";
import type { Page } from "../app";
import { kbd, num, secs } from "../../../shared/fmt";
import { ICON } from "../../../shared/icons";
import { currentNaming, label, t } from "./i18n";
import { type Mark, renderFretboard } from "../../../shared/fretboard";
import { attachPopup, cardPopupHtml, type HeatKind, heatMarks, percent, returnText, whenText } from "./heat";
import { standHtml, standMarks } from "./stand";
import { createCardTable, type Face } from "./card-table";
import { createFilterBox } from "./filter-box";
import { createGuitarInput, noteText } from "./guitar-input";

const SPACE_BOUNCE_MS = 400;
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "AltGraph"]);
const ALL_NAMES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

type Phase = "idle" | "asking" | "feedback" | "paused";

/** A wrong click is heard first, the asked place right after it. */
const RIGHT_TONE_DELAY_MS = 400;

/** Pointer movement on the board (px since the answer) that counts as "I want to look": holds auto-next. */
const HOLD_MOVE_PX = 15;

export function sessionPage(mode: "learn" | "weak" | "check" | "free", deps: Partial<GuitarDeps> & { voice?: Voice } = {}): Page {
  const d: GuitarDeps = { openInput: openShared, listInputs, raf: (cb) => requestAnimationFrame(cb), caf: (id) => cancelAnimationFrame(id), ...deps };
  return (root, app) => {
    const voice = deps.voice ?? createVoice(undefined, () => app.shared.settings.calibration.a4);
    let rightToneTimer: ReturnType<typeof setTimeout> | undefined;
    const tr = t();
    const DIR_LABEL = tr.dir;
    const settings = app.state.settings;
    const inst = INSTRUMENTS.find((i) => i.id === settings.instrumentId) ?? INSTRUMENTS[0];
    const allCards = buildCards(inst);
    const byId = new Map(allCards.map((c) => [c.id, c]));
    const totals: Record<CardKind, number> = { pos2name: 0, text2name: 0, name2pos: 0, zone: 0, allnote: 0 };
    for (const c of allCards) totals[c.dir]++;
    const selector = new Selector();

    let phase: Phase = "idle";
    let card: Card | undefined;
    let spelling = "";
    let prompt = ""; // text → name: the question in words, fixed for the question
    let shownAt = 0; // when the question could be read: the clock starts here
    let movedAt = 0; // when its card started to move
    let input: InputState = { pending: 0 };
    let marks: Mark[] = [];
    let feedbackTimer: number | undefined;
    let timerLeft = 0; // ms still to wait before auto-advance
    let timerFrom = 0; // when the current wait started
    let hovering = false; // the pointer was moved on purpose on the board: hold the timer
    let pointer: { x: number; y: number } | null = null; // last pointer position on the board
    let holdFrom: { x: number; y: number } | null = null; // where the pointer was when the evaluation began
    let evaluated = false; // an evaluation exists in this session: a pause shows it
    let lastLine = "";
    let lastCorrect = true;
    // zone question in progress: spots found so far and wrong clicks
    let found = new Set<string>();
    let zoneMisses: Position[] = [];
    let extraMisses = 0; // guitar: wrong notes in a zone question that lie nowhere in the zone
    // guitar input: open only while Karten runs with guitar
    let disposed = false;
    let heardNotes: number[] = []; // what the microphone heard for the current question
    let lastStored = false; // the answer on screen was recorded (one over the time limit is not)
    let lastViaGuitar = false; // the answer on screen was played: a click on the board corrects it
    let lastClicked: { string: number; fret: number } | undefined;
    let heardAt: { string: number; fret: number } | undefined; // where the played note lies on the asked string
    let lastCorrected = false;

    const stats = (id: string) => app.state.cards[id];
    const target = (dir: Direction) => settings.targetMs[dir];
    const targetOf = (c: Card) => targetFor(c, settings.targetMs);
    const guitar = () => settings.answerInput === "guitar";
    const kinds = () => askedKinds(settings);
    /** The note of a place, keyboard input only (a guitar's microphone would hear it) and when switched on. */
    const tone = (s: number, f: number) => {
      if (settings.sound && !guitar()) voice.play(s, f);
    };
    /** Nothing rings into the next question: fade out and drop a pending "right note". */
    const silence = () => {
      clearTimeout(rightToneTimer);
      rightToneTimer = undefined;
      voice.stop();
    };
    /** Position → name and text → name: the answer is a name (keyboard or name buttons). */
    const byName = (c?: Card): c is Extract<Card, { dir: "pos2name" | "text2name" }> => c?.dir === "pos2name" || c?.dir === "text2name";
    /** A₂: the octave as subscript digits, so the result line in mono type stays one tidy run of text. */
    const noteHtml = noteText;
    const dirs = (): Direction[] => kinds().filter((k): k is Direction => k === "pos2name" || k === "name2pos");
    const kindLabel = (k: CardKind) => (k === "zone" || k === "text2name" || k === "allnote" ? tr.session.kinds[k] : DIR_LABEL[k]);
    /** The cards of a kind this page may ask: what is unlocked, in the free practice whatever fits the filter. */
    const askableIds = (k: CardKind) => (mode === "free" ? fittingIds(inst, k, settings.filter) : unlockedIdsFor(inst, k, getUnlocked(app.state, inst)));
    const conf = (c: Card) => confidence(stats(c.id), targetOf(c));
    /** A card never answered has no confidence yet: show "–", not 0,00. */
    const confText = (c: Card) => (stats(c.id)?.attempts.length ? num(conf(c), 2) : "–");

    // the daily check works off a fixed list; it stays after the last answer, for the closing words
    let run: RunCard[] = [];
    const checkList = () => checkCards(inst, app.state);
    const beginRun = () => startRun(checkList(), app.state, Date.now());
    const stillOpen = () => run.filter((r) => runState(r, app.state).state !== "known");
    /** Not to be repeated: right, and in the check also counted and not too slow. */
    const passed = (c: Card, correct: boolean) => (mode === "check" ? !stillOpen().some((r) => r.card.id === c.id) : correct);

    function pool(): Card[] {
      if (mode === "check") return stillOpen().map((r) => r.card);
      const ids = new Set(kinds().flatMap((k) => [...askableIds(k)]));
      const unlocked = allCards.filter((c) => ids.has(c.id));
      return mode === "weak" ? weakPool(unlocked, settings.weakN, conf) : unlocked;
    }

    root.innerHTML = `
      <a class="back" href="#/notes">${ICON.arrowLeft} ${tr.back.replace("← ", "")}</a>
      <div class="ct-head"><h1>${{ learn: tr.session.titleLearn, weak: tr.session.titleWeak, check: tr.check.title, free: tr.session.titleFree }[mode]}</h1>${mode === "check" ? `<span class="check-run" data-run hidden></span>` : ""}</div>
      <div class="head" data-head>
        <div class="head-row">
          <span class="multi" data-types>
            <button type="button" class="multi-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="session-types" title="${tr.session.types}"></button>
            <span class="multi-pop" id="session-types" role="group" aria-label="${tr.session.types}" hidden>
              ${CARD_KINDS.map((k) => `<label><input type="checkbox" value="${k}"> ${kindLabel(k)}<span class="kind-count" data-kind-count="${k}"></span>${KEYBOARD_ONLY.includes(k) ? ` <span class="only-kb" data-only-kb>${tr.session.onlyKeyboard}</span>` : ""}</label>`).join("")}
            </span></span>
          <span class="inseg" role="group" aria-label="${tr.session.input}" data-input-mode><span class="inseg-label">${tr.session.input}</span>
            <button type="button" data-mode="keyboard">${tr.session.keyboard}</button><button type="button" data-mode="guitar">${tr.session.guitar}</button></span>
          <button type="button" class="chip" data-chip-target aria-haspopup="dialog" aria-expanded="false" aria-controls="session-settings"></button>
          <button type="button" class="chip" data-chip-auto aria-haspopup="dialog" aria-expanded="false" aria-controls="session-settings"></button>
          <span class="head-spacer"></span>
          <span class="settings-wrap" data-settings-wrap>
            <button type="button" class="icon-btn" data-settings-btn aria-label="${tr.session.settings}" title="${tr.session.settings}" aria-haspopup="dialog" aria-expanded="false" aria-controls="session-settings">${ICON.sliders}</button>
            <div class="settings-pop" id="session-settings" data-settings role="group" aria-label="${tr.session.settings}" hidden>
              <h2>${tr.session.targets}</h2>
              <label>${DIR_LABEL.pos2name}<span><input type="number" min="0.1" max="30" step="0.1" data-target="pos2name"> s</span></label>
              <label>${DIR_LABEL.name2pos}<span><input type="number" min="0.1" max="30" step="0.1" data-target="name2pos"> s</span></label>
              <label>${tr.session.guitar}<span><input type="number" min="0.1" max="30" step="0.1" data-target-guitar> s</span></label>
              <h2>${tr.autoNext} <span class="settings-for" data-auto-for></span></h2>
              <label class="settings-check"><input type="checkbox" data-autonext> ${tr.session.autoOn}</label>
              <label>${tr.session.autoOk}<span><input type="number" min="0.5" max="10" step="0.1" data-auto-ok> s</span></label>
              <label>${tr.session.autoBad}<span><input type="number" min="0.5" max="10" step="0.1" data-auto-bad> s</span></label>
              <label class="settings-check"><input type="checkbox" data-sound> ${tr.session.soundOn}</label>
              <h2>${tr.piles.speed}</h2>
              <span class="inseg" role="group" aria-label="${tr.piles.speed}">${(Object.keys(CARD_MOTION) as CardMotion[]).map((k) => `<button type="button" data-motion="${k}">${tr.piles.speeds[k]}</button>`).join("")}</span>
              ${mode === "weak" ? `<h2>${tr.session.titleWeak}</h2><label>${tr.session.count}<span><input type="number" min="5" step="1" data-weakn></span></label>` : ""}
            </div>
          </span>
        </div>
      </div>
      <div data-stage></div>
      <div data-board></div>
      <div class="say" data-say hidden></div>
      <div class="names" data-names></div>
      ${tr.session.keysHint[currentNaming()] ? `<p class="status" data-keyshint>${tr.session.keysHint[currentNaming()]}</p>` : ""}
      <div class="stats" data-stats></div>
      <div class="autobar" data-autobar aria-hidden="true"></div>
      <p class="hint correct-hint" data-correct-hint hidden>${tr.session.correctHint}</p>
      <p class="actions"><button type="button" class="primary" data-next hidden>${tr.next} ${kbd("Space")}</button> <span class="pause-hint" data-pausehint hidden>${kbd("P")} ${tr.session.pause}</span></p>
      <section class="eval" data-eval hidden></section>
      <p class="hint" data-hint></p>`;
    const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
    // the guitar input (meter row, tuner, answers) shared with the drill
    const gi = createGuitarInput({
      app,
      deps: d,
      isWanted: guitar,
      onAnswer: (a) => phase === "asking" && onGuitarAnswer(a),
      onState: (kind) => {
        if (disposed) return;
        if (kind === "ended" && (phase === "asking" || phase === "feedback")) pause();
        else if (kind !== "opened") renderStage();
      },
    });
    $("[data-head]").append(gi.row);
    const filterBox = mode === "free" ? createFilterBox(inst, settings, onFilter) : null;
    if (filterBox) $("[data-head]").after(filterBox.el);
    /** Other cards are asked now: a question on the table is dropped without an attempt; a paused round ends, its list was the old choice's. */
    function onFilter() {
      app.save();
      renderStatus();
      if (phase === "paused") end();
      else if (phase === "asking" || phase === "feedback") nextQuestion();
      else renderStage();
    }
    const withMic = (then: () => void) => (guitar() ? gi.open(then) : then());
    const stage = $<HTMLElement>("[data-stage]");
    const say = $<HTMLElement>("[data-say]");
    const board = $<HTMLElement>("[data-board]");
    const table = createCardTable(stage, () => CARD_MOTION[settings.cardMotion]);
    const motionBtns = [...root.querySelectorAll<HTMLButtonElement>("[data-motion]")];
    const renderMotion = () => motionBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.motion === settings.cardMotion)));
    for (const b of motionBtns)
      b.addEventListener("click", () => {
        settings.cardMotion = b.dataset.motion as CardMotion;
        app.save();
        renderMotion();
      });
    renderMotion();
    const names = $<HTMLElement>("[data-names]");
    const nextBtn = $<HTMLButtonElement>("[data-next]");
    const pauseHint = $<HTMLElement>("[data-pausehint]");
    const evalEl = $<HTMLElement>("[data-eval]");
    const popup = attachPopup(root);
    nextBtn.addEventListener("click", () => phase === "feedback" && nextQuestion());
    // auto-advance: own on/off and waits per input; the bar shows the wait, the pointer on the evaluation holds it
    const auto = () => settings.autoNextBy[settings.answerInput];
    const autoNext = $<HTMLInputElement>("[data-autonext]");
    const autoOk = $<HTMLInputElement>("[data-auto-ok]");
    const autoBad = $<HTMLInputElement>("[data-auto-bad]");
    const autobar = $<HTMLElement>("[data-autobar]");
    const renderAutoControls = () => {
      autoNext.checked = auto().on;
      autoOk.value = String(auto().okMs / 1000);
      autoBad.value = String(auto().badMs / 1000);
    };
    renderAutoControls();
    const soundBox = $<HTMLInputElement>("[data-sound]");
    soundBox.checked = settings.sound;
    soundBox.addEventListener("change", () => {
      settings.sound = soundBox.checked;
      app.save();
      if (!settings.sound) silence();
    });
    autoNext.addEventListener("change", () => {
      auto().on = autoNext.checked;
      app.save();
      renderChips();
      // applies to the answer on screen too, not only from the next one on; a running timer keeps its deadline
      if (phase === "feedback") {
        if (!auto().on) stopAutoNext();
        else if (!autobar.hasAttribute("data-running")) startAutoNext(lastCorrect);
      }
    });
    for (const [el, k] of [[autoOk, "okMs"], [autoBad, "badMs"]] as const)
      el.addEventListener("change", () => {
        const v = Number(el.value);
        if (Number.isFinite(v) && v > 0) auto()[k] = Math.round(Math.min(10, Math.max(0.5, v)) * 10) * 100;
        el.value = String(auto()[k] / 1000);
        app.save();
        renderChips();
      });
    function stopAutoNext() {
      clearTimeout(feedbackTimer);
      feedbackTimer = undefined;
      timerLeft = 0;
      autobar.removeAttribute("data-running");
      autobar.removeAttribute("data-paused");
    }
    function runTimer() {
      if (hovering) return void autobar.setAttribute("data-paused", "");
      autobar.removeAttribute("data-paused");
      timerFrom = Date.now();
      feedbackTimer = window.setTimeout(nextQuestion, timerLeft);
    }
    function holdTimer() {
      if (feedbackTimer === undefined) return;
      clearTimeout(feedbackTimer);
      feedbackTimer = undefined;
      timerLeft = Math.max(0, timerLeft - (Date.now() - timerFrom));
      autobar.setAttribute("data-paused", "");
    }
    function startAutoNext(correct: boolean) {
      stopAutoNext();
      hovering = false;
      holdFrom = pointer; // movement is measured from where the pointer was at the answer
      if (!auto().on) return;
      timerLeft = correct ? auto().okMs : auto().badMs;
      autobar.style.animationDuration = `${timerLeft}ms`;
      void autobar.offsetWidth; // restart the bar's animation
      autobar.setAttribute("data-running", "");
      runTimer();
    }
    // only a clear movement on the board holds (a twitch after a click does not); it resumes when the pointer leaves
    const boardEl = $<HTMLElement>("[data-board]");
    boardEl.addEventListener("mousemove", (e) => {
      const at = { x: e.clientX, y: e.clientY };
      if (phase !== "feedback") return void (pointer = at);
      holdFrom ??= pointer ?? at;
      pointer = at;
      if (hovering || Math.hypot(at.x - holdFrom.x, at.y - holdFrom.y) < HOLD_MOVE_PX) return;
      hovering = true;
      holdTimer();
    });
    boardEl.addEventListener("mouseleave", () => {
      pointer = null;
      if (!hovering) return;
      hovering = false;
      if (autobar.hasAttribute("data-running") && feedbackTimer === undefined && phase === "feedback") runTimer();
    });
    // positions locked by lowering a target on this page; raising it again gives back those that sit at the new value
    const lockedByDrop: Record<Direction, Set<number>> = { pos2name: new Set(), name2pos: new Set() };

    for (const dir of ["pos2name", "name2pos"] as Direction[]) {
      const el = $<HTMLInputElement>(`[data-target='${dir}']`);
      el.value = String(target(dir) / 1000);
      el.addEventListener("change", () => {
        const v = Number(el.value);
        if (!Number.isFinite(v) || v <= 0) return void (el.value = String(target(dir) / 1000));
        const next = Math.round(Math.min(30, Math.max(0.1, v)) * 1000);
        setGuitarScale({ ...settings.targetMs, [dir]: next }); // guitar times are read against name→position
        const u = getUnlocked(app.state, inst);
        if (next !== target(dir))
          u[dir] = applyTargetChange(inst, dir, u[dir], lockedByDrop[dir], next < target(dir) ? "lower" : "raise", (id) => isSeated(stats(id), next));
        settings.targetMs[dir] = next;
        setGuitarScale(settings.targetMs);
        app.save();
        renderStatus();
        renderStage();
        if (phase === "feedback" && card) renderEval(card.dir);
      });
    }
    // card types: a combo box with checkboxes; the last remaining type cannot be unticked
    const picker = $<HTMLElement>("[data-types]");
    const pickBtn = picker.querySelector<HTMLButtonElement>(".multi-btn")!;
    const pickPop = picker.querySelector<HTMLElement>(".multi-pop")!;
    const boxes = [...pickPop.querySelectorAll<HTMLInputElement>("input")];
    const renderPicker = () => {
      for (const b of boxes) {
        const off = guitar() && KEYBOARD_ONLY.includes(b.value as CardKind);
        b.checked = kinds().includes(b.value as CardKind);
        b.disabled = off || (b.checked && kinds().length === 1);
        (b.parentElement as HTMLElement).title = off ? tr.session.onlyKeyboard : "";
      }
      for (const el of pickPop.querySelectorAll<HTMLElement>("[data-only-kb]")) el.hidden = !guitar();
      pickBtn.innerHTML = `${kinds().map(kindLabel).join(", ")} ${ICON.chevronDown}`;
    };
    const openPicker = (open: boolean) => {
      if (!open && pickPop.contains(document.activeElement)) pickBtn.focus(); // focus must not stay in a hidden box
      pickPop.hidden = !open;
      pickBtn.setAttribute("aria-expanded", String(open));
    };
    pickBtn.addEventListener("click", () => {
      openSettings(false); // one popover at a time
      openPicker(pickPop.hidden !== false); // hidden may also be "until-found"
    });
    const onDocClick = (e: MouseEvent) => {
      if (!picker.contains(e.target as Node)) openPicker(false);
    };
    document.addEventListener("click", onDocClick);
    for (const b of boxes)
      b.addEventListener("change", () => {
        // with guitar and only keyboard-only kinds chosen, name → position is ticked as a fallback, not as a choice
        const fallback = guitar() && settings.cardTypes.every((k) => KEYBOARD_ONLY.includes(k));
        const chosen = CARD_KINDS.filter((k) => boxes.find((x) => x.value === k)!.checked && !(fallback && k === "name2pos"));
        // with guitar the keyboard-only boxes are greyed: keep whether the keyboard asks them
        const kept = guitar() ? settings.cardTypes.filter((k) => KEYBOARD_ONLY.includes(k)) : [];
        settings.cardTypes = CARD_KINDS.filter((k) => kept.includes(k) || (chosen.includes(k) && !(guitar() && KEYBOARD_ONLY.includes(k))));
        renderPicker();
        renderStatus();
        app.save();
        renewRun();
        if (phase === "asking" || phase === "feedback") nextQuestion();
        else renderStage(); // other cards lie on the piles now
      });
    renderPicker();
    if (mode === "weak") {
      const el = $<HTMLInputElement>("[data-weakn]");
      el.value = String(settings.weakN);
      el.addEventListener("change", () => {
        settings.weakN = Math.max(5, Math.round(Number(el.value) || 10));
        el.value = String(settings.weakN);
        app.save();
        renderStage();
      });
    }

    const targetGuitar = $<HTMLInputElement>("[data-target-guitar]");
    targetGuitar.value = String(settings.targetMs.guitar / 1000);
    targetGuitar.addEventListener("change", () => {
      const v = Number(targetGuitar.value);
      const before = settings.targetMs.guitar;
      if (Number.isFinite(v) && v > 0) settings.targetMs.guitar = Math.round(Math.min(30, Math.max(0.1, v)) * 1000);
      targetGuitar.value = String(settings.targetMs.guitar / 1000);
      setGuitarScale(settings.targetMs);
      // guitar answers count for name → position: lock and give back there, like the keyboard target does
      if (settings.targetMs.guitar !== before) {
        const u = getUnlocked(app.state, inst);
        const change = settings.targetMs.guitar < before ? "lower" : "raise";
        u.name2pos = applyTargetChange(inst, "name2pos", u.name2pos, lockedByDrop.name2pos, change, (id) => isSeated(stats(id), target("name2pos")));
      }
      app.save();
      renderStatus();
      renderStage();
      if (phase === "feedback" && card) renderEval(card.dir);
    });
    const modeBtns = [...root.querySelectorAll<HTMLButtonElement>("[data-input-mode] button")];
    function renderInputControls() {
      for (const b of modeBtns) b.setAttribute("aria-pressed", String(b.dataset.mode === settings.answerInput));
      gi.setShown(guitar());
      $("[data-auto-for]").textContent = `(${guitar() ? tr.session.guitar : tr.session.keyboard})`;
      renderChips();
    }

    /** "Ziel 5 s" / "Ziel 3 / 3 s" and "Auto 1,5 / 4 s" / "Auto aus": the values of the active input at a glance. */
    const sec = (ms: number) => num(ms / 1000, ms % 1000 ? 1 : 0);
    function renderChips() {
      const targets = guitar()
        ? [settings.targetMs.guitar]
        : [...new Set(kinds().map((k) => (KEYBOARD_ONLY.includes(k) ? "pos2name" : "name2pos")))].sort().reverse().map((d) => settings.targetMs[d]);
      $("[data-chip-target]").textContent = tr.session.chipTarget(targets.map(sec).join(" / "));
      const a = auto();
      $("[data-chip-auto]").textContent = a.on ? tr.session.chipAuto(sec(a.okMs), sec(a.badMs)) : tr.session.chipAutoOff;
    }

    // settings popover: the values changed now and then, out of the way; Esc and an outside click close it
    const settingsWrap = $<HTMLElement>("[data-settings-wrap]");
    const settingsPop = $<HTMLElement>("[data-settings]");
    const settingsBtn = $<HTMLButtonElement>("[data-settings-btn]");
    const openSettings = (open: boolean) => {
      settingsPop.hidden = !open;
      for (const b of [settingsBtn, $("[data-chip-target]"), $("[data-chip-auto]")]) b.setAttribute("aria-expanded", String(open));
    };
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openPicker(false);
      openSettings(settingsPop.hidden !== false); // hidden may also be "until-found"
    });
    for (const chip of ["[data-chip-target]", "[data-chip-auto]"])
      $(chip).addEventListener("click", (e) => {
        e.stopPropagation();
        openPicker(false);
        openSettings(true);
      });
    const onSettingsOutside = (e: MouseEvent) => {
      if (!settingsWrap.contains(e.target as Node)) openSettings(false);
    };
    document.addEventListener("click", onSettingsOutside);

    for (const b of modeBtns) b.addEventListener("click", () => setInput(b.dataset.mode as "keyboard" | "guitar"));
    function setInput(m: "keyboard" | "guitar") {
      if (settings.answerInput === m) return;
      const running = phase === "asking" || phase === "feedback";
      settings.answerInput = m;
      if (m === "guitar") silence();
      app.save();
      if (m === "keyboard") gi.close();
      else if (!running) void withMic(() => {}); // level, gate and tuner work before the first question
      gi.clearError();
      renderInputControls();
      renderPicker();
      renderAutoControls();
      renderStatus();
      renewRun();
      if (phase === "paused") {
        card = undefined; // asked for the other input: resume with a fresh card
        table.clear();
      }
      if (!running) return renderStage();
      // the question on screen was asked for the other input: drop it without an attempt and ask anew
      stopAutoNext();
      gi.disarm();
      leaveTable();
      card = undefined;
      phase = "paused";
      renderStage();
      void withMic(nextQuestion);
    }

    /**
     * Alle Stellen on the guitar goes string by string (low E first): pitch alone cannot tell strings apart, and on
     * frets 0–12 the same pitch lies on up to three strings. The current string is the lowest one with an open place.
     */
    const currentString = (c: ZoneCard) => Math.min(...c.positions.filter((p) => !found.has(`${p.string}:${p.fret}`)).map((p) => p.string));
    function allNotePlayed(c: ZoneCard, midi: number, ms: number) {
      const cur = currentString(c);
      const spot = c.positions.find((p) => p.string === cur && !found.has(`${p.string}:${p.fret}`) && inst.strings[p.string] + p.fret === midi);
      if (spot) {
        found.add(`${spot.string}:${spot.fret}`);
        marks.push({ ...spot, kind: "correct" });
      } else if (midi % 12 === c.pc) {
        return; // the right name for another string or octave: it counts when its string comes
      } else {
        const fret = midi - inst.strings[cur];
        if (fret < c.from || fret > c.to) extraMisses++;
        else if (!zoneMisses.some((m) => m.string === cur && m.fret === fret)) {
          zoneMisses.push({ string: cur, fret });
          marks.push({ string: cur, fret, kind: "wrong" });
        }
      }
      if (found.size === c.positions.length) return answer(zoneMisses.length === 0 && extraMisses === 0, "", undefined, { input: "guitar", ms });
      gi.arm(shownAt, accepts()); // the next open places are the right notes now
      renderBoard();
    }

    /** One played note: decides a name → position card, or finds/misses a spot of a zone. */
    function onGuitarAnswer(a: GuitarAnswer) {
      if (!card) return;
      heardNotes.push(a.midi);
      const ms = Math.max(0, a.tMs - shownAt);
      if (card.dir === "name2pos") {
        const open = inst.strings[card.string];
        const fret = a.midi - open;
        const onString = fret >= 0 && fret <= inst.frets ? { string: card.string, fret } : undefined;
        return answer(card.frets.some((f) => open + f === a.midi), "", onString, { input: "guitar", ms });
      }
      if (card.dir === "allnote") return allNotePlayed(card, a.midi, ms);
      if (card.dir !== "zone") return;
      const z = card;
      const spot = z.positions.find((p) => inst.strings[p.string] + p.fret === a.midi);
      if (spot) {
        const key = `${spot.string}:${spot.fret}`;
        if (found.has(key)) return;
        found.add(key);
        marks.push({ ...spot, kind: "correct" });
        gi.arm(shownAt, accepts()); // the found spot no longer counts as the right note
      } else if (a.midi % 12 === z.pc) {
        return; // the right name in another octave lies outside the zone: ignored, like a click beside it
      } else {
        const inZone = positionsFor(inst, a.midi).filter((p) => p.fret >= z.from && p.fret <= z.to);
        if (!inZone.length) extraMisses++;
        for (const p of inZone)
          if (!zoneMisses.some((m) => m.string === p.string && m.fret === p.fret)) {
            zoneMisses.push(p);
            marks.push({ ...p, kind: "wrong" });
          }
      }
      if (found.size === z.positions.length) answer(zoneMisses.length === 0 && extraMisses === 0, "", undefined, { input: "guitar", ms });
      else renderBoard();
    }

    // keyboard answers must not go to a focused control (select type-ahead, number input)
    root.addEventListener("change", (e) => {
      const el = e.target as HTMLElement;
      if (!el.closest?.("[data-settings], .multi-pop")) el.blur?.(); // open popovers keep focus; closing them hands it back
    });

    for (const pc of ALL_NAMES) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = isNatural(pc) ? label(pc, "sharp") : `${label(pc, "sharp")}/${label(pc, "flat")}`;
      b.addEventListener("mousedown", (e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        if (phase === "asking" && byName(card)) answer(pc === card.pc, b.textContent!);
      });
      names.appendChild(b);
    }

    /** Daily check: other cards are asked now, so the list starts anew. */
    function renewRun() {
      if (mode !== "check") return;
      run = phase === "idle" ? [] : beginRun();
      if (phase === "paused") {
        card = undefined;
        table.clear();
      }
      if (phase === "idle" || phase === "paused") renderStage();
    }

    /** Daily check: how much is left; the piles show the rest. */
    function renderRun() {
      if (mode !== "check") return;
      const el = $<HTMLElement>("[data-run]");
      el.hidden = phase === "idle";
      const missed = run.filter((r) => runState(r, app.state).state === "missed").length;
      el.innerHTML = el.hidden ? "" : `<strong>${tr.check.left(stillOpen().length, run.length)}</strong>${missed ? ` <span>${tr.check.back(missed)}</span>` : ""}`;
    }

    /** The pile a card lies on now; null: it is not in this check any more. */
    function pileOf(c: Card): PileId | null {
      if (mode !== "check") return learnPile(isSeated(stats(c.id), targetOf(c)));
      const r = run.find((x) => x.card.id === c.id);
      return r ? checkPile(r, app.state, Date.now()) : null;
    }
    function renderPiles() {
      // before a check the due cards lie ready; Karten shows what is unlocked, Weak Spots the weakest there are now
      const cards = mode === "check" && !run.length ? dueCards(checkList(), Date.now()).map((c) => c.card) : mode === "check" ? run.map((r) => r.card) : pool();
      const on = cards.map((c) => ({ id: c.id, pile: pileOf(c) ?? "open" }));
      const locked = mode === "learn" ? kinds().reduce((n, k) => n + totals[k] - askableIds(k).size, 0) : 0;
      const side = (ids: PileId[]) =>
        ids.map((id) => ({ id, name: tr.piles[id], cards: on.filter((c) => c.pile === id).map((c) => c.id), extra: id === "stock" ? locked : 0 }));
      table.piles(side(PILES[mode].left), side(PILES[mode].right));
    }
    /** The card on the table goes: filed when it was answered, else simply gone. */
    function leaveTable() {
      const to = card && phase === "feedback" ? pileOf(card) : null;
      if (to) table.put(to);
      else table.clear();
    }
    /** What the asked card shows now. */
    function faceOf(c: Card): Face {
      const answered = phase === "feedback";
      const pending = input.pending === 1 ? "♯ _" : input.pending === -1 ? "♭ _" : "?";
      const face: Face = byName(c)
        ? { big: answered ? label(c.pc, "sharp") : pending, ...(c.dir === "text2name" ? { prompt } : answered ? {} : { kind: tr.piles.which }) }
        : { big: spelling, sub: isArea(c) ? (c.dir === "allnote" ? tr.session.allRange : tr.session.zoneRange(c.from, c.to)) : tr.string(stringNumber(inst, c.string)), ...(answered ? {} : { kind: tr.piles.where }) };
      if (!answered) return face;
      if (!lastStored) return { ...face, note: tr.piles.notCounted };
      const ok = passed(c, lastCorrect);
      const note =
        mode !== "check" ? tr.piles[pileOf(c) === "solid" ? "sits" : "notYet"]
        : ok ? whenText(dueAt(memoryOf(stats(c.id), targetOf(c))!) - Date.now())
        : lastCorrect ? tr.check.tooSlow : tr.piles.oneMore;
      return { ...face, note, mark: ok ? "ok" : "bad" };
    }

    /** Daily check outside a run: what is due, or that it is done and when the next card comes. */
    function checkIdle(): string {
      const now = Date.now();
      const list = checkList();
      const button = (text: string) => `<p class="actions"><a class="button primary" href="#/notes/karten">${text}</a></p>`;
      if (!list.length) return `<div class="sub">${tr.check.empty}${button(tr.session.titleLearn)}</div>`;
      const due = dueCards(list, now).length;
      const next = nextDue(list, now);
      const lapsed = run.filter((r) => runState(r, app.state).lapsed).length;
      const start = `${kbd("Space")} ${tr.session.toStart}`;
      const lines = [
        lapsed ? tr.check.lapsed(lapsed) : "",
        due ? (run.length ? `${tr.check.dueAgain(due)} · ${start}` : start) : next ? tr.check.next(whenText(next.dueAt - now)) : "",
      ];
      const title = run.length ? tr.check.finished(run.length) : due ? tr.check.due(due) : tr.check.nothing;
      return `<div class="check-idle"><div class="prompt">${title}</div>${lines.filter(Boolean).map((l) => `<div class="sub">${l}</div>`).join("")}${due ? "" : button(tr.check.more)}</div>`;
    }

    function renderStatus() {
      const u = getUnlocked(app.state, inst);
      // how far each type is unlocked (free practice: how many cards fit), right where the types are chosen: "Bild → Name (14/78)"
      for (const el of root.querySelectorAll<HTMLElement>("[data-kind-count]")) {
        const k = el.dataset.kindCount as CardKind;
        el.textContent = ` (${askableIds(k).size}/${totals[k]})`;
      }
      filterBox?.count(pool().length);
      renderChips();
      $("[data-stats]").innerHTML = lastLine; // built from our own strings and numbers only
      const order = unlockOrder(inst);
      const hints =
        mode === "learn"
          ? (["pos2name", "name2pos"] as Direction[])
              .filter((d) => u[d].length === order.length && [...askableIds(d)].every((id) => isSeated(stats(id), target(d))))
              .map((d) => tr.session.allSeatedHint(secs(target(d), 1), DIR_LABEL[d]))
          : [];
      $("[data-hint]").textContent = hints.join(" ");
      idleStand();
    }
    /** Before a round Karten shows where the cards stand, without a pause first. */
    function idleStand() {
      if (mode === "learn" && phase === "idle" && kinds().length) renderEval(kinds()[0]);
    }

    function zoneClick(s: number, f: number) {
      if (!isArea(card) || f < card.from || f > card.to) return; // outside the zone: ignored
      const key = `${s}:${f}`;
      if (pitchClass(inst, s, f) === card.pc) {
        if (found.has(key)) return;
        found.add(key);
        marks.push({ string: s, fret: f, kind: "correct" });
      } else {
        if (zoneMisses.some((m) => m.string === s && m.fret === f)) return;
        zoneMisses.push({ string: s, fret: f });
        marks.push({ string: s, fret: f, kind: "wrong" });
      }
      tone(s, f);
      if (found.size === card.positions.length) answer(zoneMisses.length === 0, "");
      else renderBoard();
    }

    function renderBoard() {
      const click = (s: number, f: number) => {
        if (phase === "feedback" && lastViaGuitar) return correctLast(s, f);
        if (phase !== "asking" || guitar()) return;
        if (isArea(card)) return zoneClick(s, f);
        if (card?.dir !== "name2pos" || s !== card.string) return; // other strings ignored
        answer(card.frets.includes(f), "", { string: s, fret: f });
      };
      const hl =
        card?.dir === "name2pos" && phase !== "idle" ? card.string
        : card?.dir === "allnote" && guitar() && phase === "asking" ? currentString(card) // string by string on the guitar
        : undefined;
      const zone = isArea(card) && phase !== "idle" ? ([card.from, card.to] as [number, number]) : undefined;
      board.replaceChildren(renderFretboard(inst, { marks, highlightString: hl, zone, onFretClick: click }));
    }

    function posText(c: Card): string {
      if (isArea(c)) return `${label(c.pc, "sharp")} · ${tr.session.zoneRange(c.from, c.to)}`;
      const where = byName(c) ? tr.stringFret(stringNumber(inst, c.string), c.fret) : tr.string(stringNumber(inst, c.string));
      return `${label(c.pc, "sharp")} (${where})`;
    }

    /** Daily check: how well the card was remembered, why it came, and when it returns. */
    function recallText(c: Card, correct: boolean): string {
      const s = stats(c.id)!; // the check only asks cards answered before
      const known = passed(c, correct);
      const parts: string[] = [];
      if (!lastStored) parts.push(tr.check.notCounted);
      else if (s.attempts.length - run.find((r) => r.card.id === c.id)!.from === 1) { // a repeat says nothing about the days before
        const askedAt = s.attempts.at(-1)!.ts;
        const before = memoryOf({ ...s, attempts: s.attempts.slice(0, -1) }, targetOf(c))!;
        parts.push(tr.check.recallWas(percent(recallAt(before, askedAt))));
        if (dueByCap(before, askedAt)) parts.push(tr.check.byCap(CAP_DAYS));
      }
      if (lastStored && correct && !known) parts.push(tr.check.tooSlow);
      return [...parts, known ? returnText(dueAt(memoryOf(s, targetOf(c))!), Date.now()) : tr.check.repeat].join(" · ");
    }

    /** What the evaluation's board needs again when it is redrawn on its own (switch, hovering a row). */
    let evalBoard: { board: HeatKind; weights: { id: string; w: number }[]; hidden: string | null } | null = null;
    let standBoard: Direction | null = null; // the board the switch chose; kept until the session ends
    let hoverBoard: Direction | null = null; // the direction of the row under the pointer
    let standHot: string | null = null;

    function renderEval(kind: CardKind) {
      evaluated = true;
      // zones live on the name→position board, text → name on the position → name board
      const dir: Direction = kind === "zone" || kind === "allnote" ? "name2pos" : kind === "text2name" ? "pos2name" : kind;
      const now = Date.now();
      const p = pool();
      let html = "";
      const weights = p.map((c) => ({ id: c.id, w: cardWeight(stats(c.id), targetOf(c), now) }));
      const hidden = phase === "paused" && card ? card.id : null; // paused while asking: never give the answer away
      if (mode === "learn") {
        for (const d of dirs()) html += standHtml({ inst, dir: d, state: app.state, weights, hidden });
        if (kinds().includes("zone")) {
          const zoneIds = askableIds("zone");
          const zones = allCards.filter((c) => c.dir === "zone" && zoneIds.has(c.id));
          const weakest = [...zones].sort((a, b) => conf(a) - conf(b)).slice(0, 5);
          html += `<div class="outlook"><h2>${tr.session.zonesFree(zones.length, totals.zone)}</h2>
            ${weakest.length ? `<div>${tr.session.weakestZones}</div><ul>${weakest.map((c) => `<li>${posText(c)} · ${tr.confidence} ${confText(c)}</li>`).join("")}</ul>` : ""}</div>`;
        }
        if (kinds().includes("allnote")) {
          const ids = askableIds("allnote");
          const free = allCards.filter((c) => c.dir === "allnote" && ids.has(c.id));
          const weakest = [...free].sort((a, b) => conf(a) - conf(b)).slice(0, 5);
          html += `<div class="outlook"><h2>${tr.session.kinds.allnote}: ${tr.free(free.length, totals.allnote)}</h2>
            ${weakest.length ? `<div>${tr.session.weakest}</div><ul>${weakest.map((c) => `<li>${posText(c)} · ${tr.confidence} ${confText(c)}</li>`).join("")}</ul>` : ""}</div>`;
        }
      } else if (mode === "check") {
        // only answered cards: the list names the notes, so an open one would give its answer away
        const list = run
          .filter((r) => runState(r, app.state).state !== "open")
          .sort((a, b) => stats(b.card.id)!.attempts.at(-1)!.ts - stats(a.card.id)!.attempts.at(-1)!.ts)
          .slice(0, 8)
          .map(({ card: c }) => `<li>${posText(c)} · ${kindLabel(c.dir)} · ${passed(c, true) ? returnText(dueAt(memoryOf(stats(c.id), targetOf(c))!), now) : tr.check.repeat}</li>`);
        html = list.length ? `<div class="outlook"><h2>${tr.check.runHead}</h2><ul>${list.join("")}</ul></div>` : "";
      } else {
        // the whole neck may be chosen: only the weakest that were answered, and while one is asked in a pause no row with its note
        const rows = mode === "free" ? weakPool(p.filter((c) => stats(c.id)?.attempts.length && !(hidden && c.pc === card?.pc)), 8, conf) : p;
        const list = rows.map((c) => `<li>${posText(c)} · ${kindLabel(c.dir)} · ${tr.confidence} ${confText(c)}</li>`);
        html = list.length ? `<div class="outlook"><h2>${tr.session.weakest}</h2><ul>${list.join("")}</ul></div>` : "";
      }
      const board: HeatKind = kind === "text2name" ? "text2name" : dir; // text → name shows its own learning state
      const switcher =
        mode === "learn" && dirs().length > 1 // one direction: nothing to switch to
          ? `<span class="inseg" role="group" aria-label="${tr.stand.board}">${dirs().map((d) => `<button type="button" data-stand-board="${d}">${DIR_LABEL[d]}</button>`).join("")}</span>`
          : "";
      evalEl.innerHTML = `<div class="outlooks">${html}</div><div class="stand-board"><h2 data-eval-head></h2>${switcher}</div><div data-eval-board></div>`;
      evalBoard = { board, weights, hidden };
      drawEvalBoard();
    }

    function drawEvalBoard() {
      if (!evalBoard) return;
      const { weights, hidden } = evalBoard;
      const chosen = hoverBoard ?? standBoard;
      const shown: HeatKind = mode === "learn" && chosen && dirs().includes(chosen) ? chosen : evalBoard.board;
      const marks =
        mode === "learn" && shown !== "text2name" && dirs().includes(shown)
          ? standMarks({ inst, dir: shown, state: app.state, weights, hidden }, standHot)
          : heatMarks(inst, shown, app.state, mode !== "free");
      $("[data-eval-head]").textContent = tr.session.overview(kindLabel(shown));
      for (const b of evalEl.querySelectorAll<HTMLButtonElement>("[data-stand-board]")) b.setAttribute("aria-pressed", String(b.dataset.standBoard === shown));
      for (const li of evalEl.querySelectorAll<HTMLElement>(".stand-rows li[data-card]")) li.classList.toggle("on", li.dataset.card === standHot);
      popup.hide();
      $("[data-eval-board]").replaceChildren(
        renderFretboard(inst, {
          marks,
          onMarkHover: (m, ev) => (m ? popup.show(ev, `${shown}:${m.string}:${m.fret}`, () => cardPopupHtml(inst, shown, m, app.state)) : popup.hide()),
        }),
      );
    }
    evalEl.addEventListener("click", (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>("[data-stand-board]")?.dataset.standBoard as Direction | undefined;
      if (!d) return;
      standBoard = d;
      hoverBoard = null;
      drawEvalBoard();
    });
    // the row (or bar field) under the pointer: its place stands out on its direction's board
    evalEl.addEventListener("pointerover", (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>(".stand-dir [data-card]")?.dataset.card ?? null;
      if (id === standHot) return;
      standHot = id;
      hoverBoard = id ? (byId.get(id)!.dir as Direction) : null;
      drawEvalBoard();
    });
    evalEl.addEventListener("pointerleave", () => {
      if (!standHot) return;
      standHot = hoverBoard = null;
      drawEvalBoard();
    });

    /** The line under the neck: what to do before the start, in a pause, at the end, or what is wrong with the input. */
    function sayHtml(): string {
      if (phase !== "idle" && phase !== "paused") return "";
      const micError = gi.error();
      if (micError) return `<div class="sub">${micError} · <a href="#/gitarre">${tr.session.guitarSetup}</a></div>`;
      if (phase === "paused") return `<div class="sub">${tr.session.paused} · ${kbd("Space")} ${tr.session.toResume}</div>`;
      if (mode === "check") return checkIdle();
      return `<div class="sub">${pool().length ? `${kbd("Space")} ${tr.session.toStart}` : mode === "free" ? tr.session.nothingMatches : tr.session.nothingFree}</div>`;
    }
    let said = "";
    function renderStage() {
      renderRun();
      renderPiles();
      names.hidden = !(byName(card) && (phase === "asking" || phase === "feedback"));
      nextBtn.hidden = phase !== "feedback";
      pauseHint.hidden = phase !== "asking" && phase !== "feedback";
      // a pause shows the last evaluation; Karten shows its stand before the start as well
      evalEl.hidden = !(phase === "feedback" || (phase === "paused" && evaluated) || (phase === "idle" && mode === "learn"));
      if (evalEl.hidden) popup.hide();
      if (card && (phase === "asking" || phase === "feedback")) table.face(faceOf(card));
      const html = sayHtml();
      if (html === said) return; // redrawn every minute: a button in it must not lose the focus
      said = html;
      say.innerHTML = html;
      say.hidden = !html;
    }

    /** What counts as the right note for the asked card: the window after a pluck prefers it (a brushed string). */
    function accepts(): (midi: number) => boolean {
      const c = card;
      if (c?.dir === "name2pos") return (m) => c.frets.some((f) => inst.strings[c.string] + f === m);
      if (c?.dir === "allnote") {
        const cur = currentString(c);
        // a right name anywhere wins the window too (and is then ignored), so a brushed neighbour string does not count
        return (m) => m % 12 === c.pc || c.positions.some((p) => p.string === cur && !found.has(`${p.string}:${p.fret}`) && inst.strings[p.string] + p.fret === m);
      }
      if (c?.dir === "zone") return (m) => c.positions.some((p) => !found.has(`${p.string}:${p.fret}`) && inst.strings[p.string] + p.fret === m);
      return () => false;
    }

    /** resumed: the card lies covered on the table, otherwise it comes from its pile. */
    function ask(resumed = false) {
      if (!card) return;
      const from = pileOf(card) ?? "open";
      input = { pending: 0 };
      marks = card.dir === "pos2name" ? [{ string: card.string, fret: card.fret, kind: "target" }] : [];
      if (card.dir === "text2name") prompt = textPrompt(stringNumber(inst, card.string), card.fret, Math.random); // no mark: only the words
      found = new Set();
      zoneMisses = [];
      extraMisses = 0;
      heardNotes = [];
      phase = "asking";
      app.ping?.();
      renderStage();
      renderBoard();
      const readable = resumed ? table.cover(false) : table.draw(card.id, faceOf(card), from);
      movedAt = performance.now();
      shownAt = movedAt + (card.dir === "pos2name" ? 0 : readable); // position → name asks on the neck, where it shows at once
      gi.arm(shownAt, accepts());
    }

    function nextQuestion() {
      silence();
      stopAutoNext();
      leaveTable();
      if (mode === "check" && phase === "idle") {
        const due = beginRun();
        if (!due.length) return renderStage(); // nothing due: what the last run left stays on the table
        run = due;
      }
      const p = pool();
      if (!p.length) return end(mode === "check"); // the check is done, or nothing is free for the chosen kinds: the page says so
      // a forced repeat must still be unlocked (or fit the filter) and in an active direction, in the check still open
      const allowed = new Set(mode === "check" ? p.map((c) => c.id) : kinds().flatMap((k) => [...askableIds(k)]));
      const now = Date.now();
      const weight = (c: Card) =>
        mode === "check" ? Math.max(0.01, 1 - recallAt(memoryOf(stats(c.id), targetOf(c))!, now)) : cardWeight(stats(c.id), targetOf(c), now);
      card = selector.next(p, weight, (id) => (allowed.has(id) ? byId.get(id) : undefined));
      spelling = isNatural(card.pc) ? label(card.pc, "sharp") : label(card.pc, Math.random() < 0.5 ? "sharp" : "flat");
      ask();
    }

    function answer(correct: boolean, given: string, clicked?: { string: number; fret: number }, via?: { input: "guitar"; ms: number }) {
      if (!card) return;
      gi.disarm();
      table.settle();
      const now = performance.now();
      // answered while the card still turned: timed from its start, and never less once it can be read
      const ms = via?.ms ?? Math.max(now - shownAt, Math.min(now, shownAt) - movedAt);
      lastCorrect = correct;
      app.ping?.();
      const maxMs = isArea(card) ? Math.max(MAX_MS, card.positions.length * MAX_MS_PER_PLACE) : MAX_MS;
      const rec = recordAttempt(stats(card.id), { ts: Date.now(), ms, correct, ...(via ? { input: via.input } : {}) }, maxMs);
      lastStored = rec !== stats(card.id); // over the limit recordAttempt gives back the old stats
      if (rec) app.state.cards[card.id] = rec;
      selector.report(card, passed(card, correct), gapFor(pool()));
      let unlocked = false;
      if (mode === "learn" && (card.dir === "pos2name" || card.dir === "name2pos")) { // text → name unlocks nothing itself
        const u = getUnlocked(app.state, inst);
        const dir = card.dir;
        const before = u[dir].length;
        u[dir] = tryUnlock(inst, dir, u[dir], (id) => isSeated(stats(id), target(dir)));
        unlocked = u[dir].length > before;
      }
      app.save();
      lastViaGuitar = !!via && lastStored; // an answer not recorded (over MAX_MS) has nothing to correct
      lastClicked = clicked;
      heardAt = via ? clicked : undefined;
      lastCorrected = false;
      showResult(correct, ms, given, clicked, !!via);
      if (lastStored) table.react(passed(card, correct));
      if (unlocked) table.deal("stock", "loose");
      startAutoNext(correct);
      if (!via) answerTone(card, correct, clicked);
    }
    /** Name answers sound the asked place; a click sounds itself and, when wrong, the asked place 0.4 s later. */
    function answerTone(c: Card, correct: boolean, clicked?: { string: number; fret: number }) {
      if (byName(c)) return tone(c.string, c.fret);
      if (c.dir !== "name2pos" || !clicked) return;
      tone(clicked.string, clicked.fret);
      if (!correct && settings.sound && !guitar())
        rightToneTimer = setTimeout(() => tone(c.string, Math.min(...c.frets)), RIGHT_TONE_DELAY_MS);
    }

    /** Marks, result line and evaluation for the answer just given or corrected. */
    function showResult(correct: boolean, ms: number, given: string, clicked: { string: number; fret: number } | undefined, played: boolean) {
      if (!card) return;
      const pc = card.pc;
      marks = [];
      inst.strings.forEach((_, s) => {
        for (let f = 0; f <= inst.frets; f++) if (pitchClass(inst, s, f) === pc) marks.push({ string: s, fret: f, kind: "same" });
      });
      if (isArea(card)) {
        for (const pos of card.positions) marks.push({ ...pos, kind: "correct" });
        for (const m of zoneMisses) marks.push({ ...m, kind: "wrong" });
      } else {
        const right = card.dir === "name2pos" ? card.frets : [card.fret];
        for (const f of right) marks.push({ string: card.string, fret: f, kind: "correct" });
        if (!correct && clicked) marks.push({ ...clicked, kind: "wrong" });
      }

      const c = confidence(stats(card.id), targetOf(card));
      lastLine = `<span class="result-icon ${correct ? "ok" : "bad"}">${correct ? ICON.check : ICON.cross}</span> ${secs(ms)} · ${tr.confidence} ${num(c, 2)}${
        !correct && given ? ` · ${tr.session.yourAnswer}: ${given}` : ""
      }${mode === "check" ? ` · ${recallText(card, correct)}` : ""}${played ? ` · ${heardText(card)}` : ""}${lastCorrected ? ` · ${correctedText(card)}` : ""}`;
      phase = "feedback";
      $<HTMLElement>("[data-correct-hint]").hidden = !played;
      renderEval(card.dir);
      renderStage();
      renderBoard();
      renderStatus();
    }

    /**
     * The microphone misheard: a click says where it was really played. name2pos: a spot on the asked string,
     * judged like a click; zone: a red spot drops that miss. The time stays, the attempt is marked corrected,
     * the timer stops for good, and an unlock may follow but never a lock.
     */
    function correctLast(s: number, f: number) {
      if (!card) return;
      const c = card;
      let correct: boolean;
      if (c.dir === "name2pos") {
        if (s !== c.string) return;
        correct = c.frets.includes(f);
        lastClicked = { string: s, fret: f };
      } else if (isArea(c)) {
        const i = zoneMisses.findIndex((m) => m.string === s && m.fret === f);
        if (i < 0) return;
        zoneMisses.splice(i, 1);
        correct = zoneMisses.length === 0 && extraMisses === 0;
      } else return;
      const st = stats(c.id);
      const last = st?.attempts.at(-1);
      if (!st || !last || last.input !== "guitar") return;
      const before = passed(c, last.correct);
      app.state.cards[c.id] = {
        ...st,
        attempts: [...st.attempts.slice(0, -1), { ...last, correct, corrected: true }],
        wrong: st.wrong + (last.correct === correct ? 0 : correct ? -1 : 1),
      };
      const after = passed(c, correct);
      if (before !== after) selector.revise(c, after, gapFor(pool()));
      let unlocked = false;
      if (mode === "learn" && c.dir === "name2pos") {
        const u = getUnlocked(app.state, inst);
        const n = u.name2pos.length;
        u.name2pos = tryUnlock(inst, "name2pos", u.name2pos, (id) => isSeated(stats(id), target("name2pos")));
        unlocked = u.name2pos.length > n;
      }
      stopAutoNext();
      lastCorrect = correct;
      lastCorrected = true;
      app.save();
      showResult(correct, last.ms, "", lastClicked, true);
      if (unlocked) table.deal("stock", "loose");
    }

    /** "heard A₂ (string 5, fret 0)" for a name → position card, the heard notes in order for a zone. */
    function heardText(c: Card): string {
      if (isArea(c)) return tr.session.heardList(heardNotes.map(noteHtml).join(", "));
      const last = heardNotes.at(-1);
      if (last === undefined) return "";
      return tr.session.heard(noteHtml(last), heardAt ? tr.stringFret(stringNumber(inst, heardAt.string), heardAt.fret) : "");
    }
    /** "corrected: string 6, fret 5" — where it was really played, next to what was heard. */
    function correctedText(c: Card): string {
      return c.dir === "name2pos" && lastClicked
        ? `${tr.session.corrected}: ${tr.stringFret(stringNumber(inst, lastClicked.string), lastClicked.fret)}`
        : tr.session.corrected;
    }

    function pause() {
      silence();
      gi.disarm();
      stopAutoNext();
      app.pauseTracking?.();
      const answered = phase === "feedback";
      if (answered) leaveTable();
      else table.cover(true);
      if (answered) card = undefined; // already answered: resume with a fresh card
      phase = "paused";
      if (!answered) marks = []; // paused while asking: no hint on the board; an answer keeps its marks to read
      if (!answered && evaluated && card) renderEval(card.dir); // the last evaluation, with the asked card's note hidden
      renderStage();
      renderBoard();
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !pickPop.hidden) {
        e.preventDefault();
        openPicker(false);
        pickBtn.focus();
        return;
      }
      if (e.key === "Escape" && !settingsPop.hidden) {
        e.preventDefault();
        openSettings(false);
        settingsBtn.focus();
        return;
      }
      if ((e.target as HTMLElement)?.closest?.("input, select")) return;
      if (MODIFIERS.has(e.key)) return;
      if ((e.key === "p" || e.key === "P") && (phase === "asking" || phase === "feedback")) {
        e.preventDefault();
        if (!e.repeat) pause();
        return;
      }
      if (phase === "feedback") {
        // only Space (next) and Esc (end) act while waiting for confirmation
        if (e.key === " ") {
          e.preventDefault();
          if (!e.repeat) nextQuestion();
        } else if (e.key === "Escape") end();
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        if (e.repeat) return;
        if (phase === "idle") void withMic(nextQuestion);
        else if (phase === "paused") void withMic(() => (card ? ask(true) : nextQuestion()));
        // a second Space right after confirming is a bounce, not a request to pause
        else if (phase === "asking" && performance.now() - shownAt > SPACE_BOUNCE_MS) pause();
        return;
      }
      if (phase === "asking" && byName(card)) {
        const r = parseKey(input, { key: e.key, shiftKey: e.shiftKey, repeat: e.repeat, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey }, currentNaming());
        if (r.handled) {
          e.preventDefault();
          input = r.state;
          if (r.answer) answer(r.answer.pc === card.pc, r.answer.label);
          else renderStage();
          return;
        }
      }
      if (e.key === "Escape" && (phase === "asking" || phase === "paused")) end();
    }

    /** done: the check is worked off and keeps its list for the closing words. */
    function end(done = false) {
      if (!done) {
        run = [];
        table.clear();
      }
      if (mode === "check") {
        lastLine = "";
        renderStatus();
      }
      silence();
      evaluated = false;
      evalBoard = standBoard = hoverBoard = standHot = null;
      gi.disarm();
      stopAutoNext();
      app.pauseTracking?.();
      phase = "idle";
      idleStand();
      card = undefined;
      marks = [];
      renderStage();
      renderBoard();
    }

    /** A tab left open: time has passed, so more may be due. */
    const recount = () => void (mode === "check" && phase === "idle" && renderStage());
    const recounting = setInterval(recount, 60_000);
    function onVisibility() {
      if (document.visibilityState === "hidden" && (phase === "asking" || phase === "feedback")) pause();
      else recount();
    }

    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    app.onHold?.((held) => held && (phase === "asking" || phase === "feedback") && pause());
    renderInputControls();
    if (guitar()) void withMic(() => {}); // tune and check the input before starting
    renderStage();
    renderBoard();
    renderStatus();

    return () => {
      disposed = true;
      clearInterval(recounting);
      clearTimeout(rightToneTimer);
      voice.dispose();
      gi.dispose();
      table.dispose();
      stopAutoNext();
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("click", onSettingsOutside);
    };
  };
}
