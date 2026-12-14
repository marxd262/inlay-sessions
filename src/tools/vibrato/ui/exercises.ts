// Exercise list and exercise mode, laid out like NoteLearner's drill: one toolbar row, the input row, a centred
// stage with what to do right now, the curve, one line of targets, details on demand, and after a run one table.
import { fromList, playClicks, type ClickPlayer } from "../../../shared/measure/clicks";
import { engine } from "../../../shared/measure/engine";
import type { StoredAttempt } from "../data";
import { midiToHz, noteName, STRING_NAMES } from "../../../shared/measure/notes";
import { P } from "../../../shared/measure/params";
import { bleedMask } from "../../../shared/measure/timing";
import { windowSamplesFor, type Note } from "../../../shared/measure/tracker";
import { EXERCISES } from "../exercises/config";
import {
  analyzeSlot, checkSlot, expandPlan, gradeAttempt, itemMidi, lowestHz, mainIssue, METRIC, passCount, rangeOf, slotTargets,
  type Attempt, type Exercise, type Item, type Plan, type Slot, type SlotResult, type TargetKey, type Targets,
} from "../exercises/grade";
import type { App, Page } from "../app";
import { exampleCurve, exampleGlyph, groupSentence, measureText, sentence, steps, yMaxFor, zonesFor } from "./explain";
import { esc, fmtRange, issueText, kbd, label } from "./fmt";
import { t, tx } from "./i18n";
import { inputRow, isSetUp } from "../../../shared/measure/ui/input-ui";
import { drawCurve, legend, startLive, VIEW_SEC, type CurveState, type CurveWindow, type Live, type Point } from "../../../shared/measure/ui/live";
import { attemptHtml, statusHtml, unvTag, worst } from "./result";

export const attemptsOf = (app: App, id: string) => app.state.attempts.filter((a) => a.ex === id);
export const inARow = (app: App, id: string) => app.state.settings.inARow[id] ?? EXERCISES[id].passRule.inARow;
/** Exercise ids in course order. */
export const ORDER = Object.keys(EXERCISES).sort((a, b) => EXERCISES[a].step.localeCompare(EXERCISES[b].step, undefined, { numeric: true }));

const ARROW_LEFT = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8H3M7 4L3 8l4 4"/></svg>`;
export const backLink = (href: string, text: string) => `<a class="back" href="${href}">${ARROW_LEFT} ${esc(text)}</a>`;

/** The * explained right under a goal line that has one (a hover title alone never reaches a phone). */
export const unvFoot = (line: string) => (line.includes('class="unv"') ? `<p class="foot" data-unv-foot>${t().exercise.unvFoot}</p>` : "");

/** All targets of an exercise in one line ("Täler ±10 c · Breite 30–70 c · …"), with unverified markers. */
export function goalLine(ex: Exercise): string {
  const parts: string[] = [];
  for (const [k, tg] of Object.entries(ex.targets) as [keyof Targets, Targets[keyof Targets]][]) {
    if (!tg || k === "centerTolCents") continue;
    parts.push(`${label(k)} <span class="goal">${esc(fmtRange(k, rangeOf(k as TargetKey, tg), ex.bpm.default))}</span>${unvTag(tg.source)}`);
  }
  const perItem = new Map<string, string[]>();
  for (const seg of ex.segments)
    for (const it of seg.items)
      for (const [k, tg] of Object.entries(it.targets ?? {}) as [keyof Targets, Targets[keyof Targets]][]) {
        if (!tg || k === "centerTolCents") continue;
        const v = `${it.label ? `${esc(tx(it.label))} ` : ""}<span class="goal">${esc(fmtRange(k, rangeOf(k as TargetKey, tg), ex.bpm.default))}</span>${unvTag(tg.source)}`;
        if (!perItem.get(k)?.includes(v)) perItem.set(k, [...(perItem.get(k) ?? []), v]);
      }
  for (const [k, vs] of perItem) parts.push(`${label(k)} ${vs.join(", ")}`);
  for (const g of ex.groupTargets ?? []) parts.push(`${label(g.kind)}${"pct" in g ? ` <span class="goal">≤ ${g.pct} %</span>` : ""}${unvTag(g.source)}`);
  return parts.join(" · ");
}

const describeItem = (it: Item) => t().exercise.where(STRING_NAMES[it.string!], it.fret!, noteName(itemMidi(it)));

export const exercisesPage: Page = (root, app) => {
  const E = t().exercise;
  const groups = new Map<string, string[]>();
  for (const id of ORDER) {
    const g = EXERCISES[id].step.split(".")[0];
    groups.set(g, [...(groups.get(g) ?? []), id]);
  }
  root.innerHTML = `${backLink("#/vibrato", t().back)}<h1>${E.list}</h1><p class="lede" style="margin-bottom:8px">${E.listLede}</p>
    ${[...groups.entries()].map(([g, ids]) => `<h2>${E.section(g)}</h2><div class="tools list">${ids.map((id) => {
      const ex = EXERCISES[id], k = passCount(attemptsOf(app, id), inARow(app, id)), done = k >= ex.passRule.count;
      const notes = expandPlan(ex, 0).slots.length;
      return `<a class="tool" href="#/vibrato/uebung/${id}"><span class="step">${esc(ex.step)}</span>${exampleGlyph(ex)}<h3>${esc(tx(ex.title))}</h3>
        <span class="tool-meta"><span>${ex.bpm.default} BPM · ${E.tones(notes)}</span><span>${done ? statusHtml("pass", E.passedShort) : E.progressShort(Math.min(k, ex.passRule.count), ex.passRule.count, inARow(app, id))}</span></span></a>`;
    }).join("")}</div>`).join("")}
    <p class="data-note"><label class="pick">${t().guitar.near} <input type="number" data-near min="0" max="100" step="5" value="${Math.round(app.state.settings.nearMissMargin * 100)}"> ${t().guitar.nearUnit}</label></p>`;
  const near = root.querySelector<HTMLInputElement>("[data-near]")!;
  near.addEventListener("change", () => {
    const v = Number(near.value);
    if (!Number.isFinite(v) || v < 0 || v > 100) return;
    app.state.settings.nearMissMargin = v / 100;
    app.save();
  });
};

/** Plain tab of the exercise's notes (one column per item; bends as 7b9, vibrato as ~). */
function tabOf(ex: Exercise): string {
  const lines: Record<number, string> = { 1: "", 2: "", 3: "", 4: "", 5: "", 6: "" };
  for (const seg of ex.segments) {
    for (const it of seg.items) {
      const txt = it.rest ? "" : `${it.fret}${it.bend ? `b${it.fret! + it.bend / 100}` : ""}~`;
      const w = Math.max(3, txt.length) + 2;
      for (const s of [1, 2, 3, 4, 5, 6]) lines[s] += "-" + (s === it.string ? txt.padEnd(w - 1, "-") : it.rest && s === 3 ? "(P)".padEnd(w - 1, "-") : "-".repeat(w - 1)) + "|";
      if ((it.repeat ?? 1) > 1) for (const s of [1, 2, 3, 4, 5, 6]) lines[s] += s === 1 ? `×${it.repeat}` : "  ";
    }
    if ((seg.repeat ?? 1) > 1) for (const s of [1, 2, 3, 4, 5, 6]) lines[s] += s === 1 ? ` ×${seg.repeat}` : "   ";
    if (seg.bpm) for (const s of [1, 2, 3, 4, 5, 6]) lines[s] += s === 6 ? ` ${seg.bpm}` : " ".repeat(String(seg.bpm).length + 1);
  }
  return [1, 2, 3, 4, 5, 6].map((s) => `${STRING_NAMES[s]} |${lines[s]}`).join("\n");
}

/** "So bestehst du": one sentence per target, with its unverified marker. */
function passList(ex: Exercise): string {
  const li: string[] = [];
  const add = (tgs: Targets, it: Item | null, prefix = "") => {
    for (const [k, tg] of Object.entries(tgs) as [keyof Targets, Targets[keyof Targets]][]) {
      if (!tg || k === "centerTolCents") continue;
      const s = sentence(k, tg, it, ex.bpm.default);
      if (s) li.push(`<li>${prefix}${esc(s)}${unvTag(tg.source)}</li>`);
    }
  };
  add(ex.targets, ex.segments[0].items.find((i) => !i.rest) ?? null);
  const seen = new Set<string>();
  for (const seg of ex.segments)
    for (const it of seg.items)
      if (it.targets && !seen.has(JSON.stringify(it.targets))) {
        seen.add(JSON.stringify(it.targets));
        add(it.targets, it, it.label ? `<strong>${esc(tx(it.label))}:</strong> ` : "");
      }
  for (const g of ex.groupTargets ?? []) li.push(`<li>${esc(groupSentence(g.kind, "pct" in g ? g.pct : undefined))}${unvTag(g.source)}</li>`);
  return `<ul>${li.join("")}</ul>`;
}

/** What gets stored per note: every graded value plus the vibrato basics. */
function storeAttempt(id: string, bpm: number, a: Attempt): StoredAttempt {
  const all = [...a.results.flatMap((r) => r.checks.map((c) => ({ c, r: r as SlotResult | undefined }))), ...a.attemptChecks.map((c) => ({ c, r: undefined as SlotResult | undefined }))];
  const issue = mainIssue(all.map((x) => x.c));
  return {
    ts: Date.now(),
    ex: id,
    bpm,
    pass: a.pass,
    issue: issue ? issueText(issue, all.find((x) => x.c === issue)?.r) : null,
    notes: a.results.map((r) => {
      const values: Record<string, number | string | boolean | null> = {};
      for (const k of Object.keys(METRIC) as TargetKey[]) {
        const v = METRIC[k](r);
        if (typeof v === "number" || typeof v === "string" || typeof v === "boolean") values[k] = v;
      }
      if (r.stopMs !== undefined) values.stopMs = r.stopMs;
      return { slot: r.slot, label: r.label ? tx(r.label) : undefined, note: noteName(r.midi), found: r.found, values, failed: r.checks.filter((c) => c.status !== "pass").map((c) => c.key) };
    }),
  };
}

export const exercisePage: Page = (root, app, id) => {
  const ex = id ? EXERCISES[id] : undefined, E = t().exercise;
  if (!ex || !id) {
    root.innerHTML = `${backLink("#/vibrato/uebungen", E.list)}<p>${E.unknown}</p>`;
    return;
  }
  const s = app.shared.settings.calibration, vs = app.state.settings, bpb = ex.beatsPerBar ?? 4;
  const fixedBpm = ex.bpm.min === ex.bpm.max, perSegment = ex.segments.some((g) => g.bpm);
  const hasBend = ex.segments.some((g) => g.items.some((i) => i.bend));
  const firstItem = ex.segments[0].items.find((i) => !i.rest)!;
  root.innerHTML = `${backLink("#/vibrato/uebungen", E.list)}
    <h1><span class="mono" style="color:var(--muted);font-size:var(--fs-l)">${esc(ex.step)}</span> ${esc(tx(ex.title))}</h1>
    <div class="head">
      <div class="fields-bar">
        ${perSegment ? `<div class="field"><span class="field-title">${E.tempo}</span><span class="field-row">${E.tempos(ex.segments.map((g) => g.bpm).join(" → "))}</span></div>`
          : fixedBpm ? `<div class="field"><span class="field-title">${E.tempo}</span><span class="field-row"><span><strong class="mono">${ex.bpm.default}</strong> BPM${unvTag(ex.bpm.source)}</span></span></div>`
          : `<div class="field"><label for="ex-bpm">${E.tempo}</label><span class="field-row"><input id="ex-bpm" type="range" data-bpm min="${ex.bpm.min}" max="${ex.bpm.max}" value="${ex.bpm.default}"><span><strong class="mono" data-bpm-val>${ex.bpm.default}</strong> BPM${unvTag(ex.bpm.source)}</span></span></div>`}
        <div class="field" role="group" aria-labelledby="ex-click"><span class="field-title" id="ex-click">${E.click}</span><span class="field-row"><label><input type="checkbox" data-sub> ${E.sub}</label></span></div>
        <div class="field"><label for="ex-rule">${E.count}</label><select id="ex-rule" data-rule><option value="row">${E.inRow(ex.passRule.count)}</option><option value="total">${E.inTotal(ex.passRule.count)}</option></select></div>
      </div>
      <div class="meter-row" data-input></div>
    </div>
    <div class="stage" aria-live="polite"><div class="big" data-big></div><div class="sub" data-sub-line></div></div>
    <div class="beats-row"><div class="beats" data-beats aria-hidden="true">${Array.from({ length: bpb }, () => "<span></span>").join("")}</div><div class="pass-count" data-count></div></div>
    <canvas class="curve" data-curve role="img" aria-label="${E.exampleNow}"></canvas>
    ${legend([["line", E.legend.target], ["zone", E.legend.zone], ...(hasBend ? [["bend", E.legend.bend] as ["bend", string]] : []), ["mark", E.legend.mark], ["window", E.legend.window]])}
    <ul class="chips" data-chips aria-live="polite"></ul>
    <div class="actions"><button type="button" class="primary" data-go>${E.start} ${kbd("Space")}</button></div>
    <p class="instr">${E.goalLine}: ${goalLine(ex)}</p>${unvFoot(goalLine(ex))}
    <p class="instr" data-msg></p>
    <details class="details">
      <summary>${E.details}</summary>
      <div class="details-body">
        <div>
          <h3>${E.howTo}</h3><p>${esc(tx(ex.instructions))}</p>
          <pre class="tab" aria-label="Tab">${esc(tabOf(ex))}</pre>
          <h3 style="margin-top:16px">${E.steps}</h3><ol>${steps(ex).map((x) => `<li>${esc(x)}</li>`).join("")}</ol>
          ${ex.assumptions?.length ? `<ul class="assume">${ex.assumptions.map((a) => `<li>${esc(E.assumption(tx(a)))}</li>`).join("")}</ul>` : ""}
        </div>
        <div>
          <h3>${E.passTitle}</h3><p style="margin-bottom:8px">${E.passIntro}</p>${passList(ex)}
          <h3 style="margin-top:16px">${E.measureTitle}</h3><ul>${measureText().map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          <p class="foot">${E.unvFoot}</p>
        </div>
      </div>
    </details>
    <div data-out></div>`;
  const $ = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const big = $("[data-big]"), subLine = $("[data-sub-line]"), curveEl = $<HTMLCanvasElement>("[data-curve]");

  let live: Live | null = null, player: ClickPlayer | null = null, plan: Plan | null = null, notes: Note[] = [], ws = 0, running = false;
  let graded: (SlotResult | null)[] = [], view: "example" | "live" | "result" = "example", resultCurve: CurveState | null = null;
  let finishTimer: ReturnType<typeof setInterval> | undefined, raf = 0;
  const L = () => s.latencySec ?? 0;
  const yMax = yMaxFor(ex);
  const bpm = () => {
    const b = Number(root.querySelector<HTMLInputElement>("[data-bpm]")?.value ?? ex.bpm.default);
    return b >= ex.bpm.min && b <= ex.bpm.max ? b : ex.bpm.default;
  };
  const windowsOf = (p: Plan, status: (i: number) => CurveWindow["status"]): CurveWindow[] =>
    p.slots.map((sl) => ({ t0: sl.start + L(), t1: sl.end + L(), label: [E.table.tone(sl.index + 1), tx(sl.item.label)].filter(Boolean).join(" · "), zones: zonesFor(ex, sl.item), bendCents: sl.item.bend, status: status(sl.index) }));

  // toolbar
  const rule = $<HTMLSelectElement>("[data-rule]");
  rule.value = inARow(app, id) ? "row" : "total";
  rule.addEventListener("change", () => {
    vs.inARow[id] = rule.value === "row";
    app.save();
    showCount();
  });
  root.querySelector<HTMLInputElement>("[data-bpm]")?.addEventListener("input", (e) => {
    $("[data-bpm-val]").textContent = (e.target as HTMLInputElement).value;
    if (!running) idleStage();
  });
  const showCount = () => {
    const k = passCount(attemptsOf(app, id), inARow(app, id)), n = ex.passRule.count;
    $("[data-count]").innerHTML = `<span class="pips">${Array.from({ length: n }, (_, i) => `<span class="${i < k ? "on" : ""}"></span>`).join("")}</span>${E.passCount(k, n, inARow(app, id))}`;
  };
  showCount();

  const idleStage = () => {
    if (view === "result") return; // the result keeps its headline until the next start
    big.textContent = describeItem(firstItem);
    subLine.textContent = `${E.idle} · ${E.idleSub(perSegment ? ex.segments[0].bpm! : bpm())}`;
    $("[data-msg]").innerHTML = !isSetUp(app) ? "" : s.latencySec === null ? `${E.noLatency} <a href="#/gitarre">${E.measureLink}</a>` : s.inputType === "mic" && !s.bleedMeasured ? `${E.noBleed} <a href="#/gitarre">${E.measureLink}</a>` : "";
  };
  const row = inputRow($("[data-input]"), app, () => idleStage(), true);
  idleStage();

  const renderChips = () => {
    if (!plan) return;
    $("[data-chips]").innerHTML = plan.slots.map((sl, i) => {
      const r = graded[i];
      if (!r) return `<li>${E.table.tone(i + 1)} <span class="msg">${running ? E.waiting : E.notFound}</span></li>`;
      const issue = mainIssue(r.checks);
      return `<li>${E.table.tone(i + 1)} ${statusHtml(worst(r.checks))}${issue ? `<span class="msg">${esc(issueText(issue, r))}</span>` : ""}</li>`;
    }).join("");
  };
  /** Grades a finished note at once against the slot it overlaps most (checks across notes come at the end). */
  const gradeNow = (n: Note) => {
    if (!plan || !n.held) return;
    let best: Slot | null = null, ov = 0;
    for (const sl of plan.slots) {
      const o = Math.min(sl.end + L(), n.endTime) - Math.max(sl.start + L(), n.attackTime);
      if (o > ov) {
        ov = o;
        best = sl;
      }
    }
    if (!best) return;
    const tg = slotTargets(ex, best.item);
    const r = analyzeSlot(best, n, { a4: s.a4, latencySec: L(), windowSec: ws / engine.state.sampleRate, centerTolCents: tg.centerTolCents?.value ?? P.freePlayTolCents.value });
    r.checks = checkSlot(r, tg, vs.nearMissMargin);
    graded[best.index] = r;
    renderChips();
  };

  const stop = (finish: boolean) => {
    clearInterval(finishTimer);
    running = false;
    player?.stop();
    player = null;
    live?.stop();
    live = null;
    app.pauseTracking?.();
    $("[data-go]").innerHTML = `${E.start} ${kbd("Space")}`;
    $("[data-beats]").querySelectorAll("span").forEach((b) => (b.className = ""));
    if (!finish || !plan) {
      view = resultCurve ? "result" : "example";
      $("[data-chips]").innerHTML = "";
      idleStage();
      return;
    }
    const a = gradeAttempt(ex, plan, notes, { a4: s.a4, latencySec: L(), windowSec: ws / engine.state.sampleRate, nearMissMargin: vs.nearMissMargin });
    graded = a.results.map((r) => (r.found ? r : null));
    renderChips();
    app.state.attempts.push(storeAttempt(id, bpm(), a));
    app.save();
    showCount();
    const p = plan;
    const points: Point[] = a.results.flatMap((r) => (r.contour ? r.contour.t.map((tt, k) => ({ t: tt, c: r.contour!.c[k], note: r.slot })) : []));
    resultCurve = { t0: p.slots[0].start + L() - 0.3, t1: p.end + L() + 0.3, points, windows: windowsOf(p, (i) => (a.results[i].found ? worst(a.results[i].checks) : "miss")), clicks: p.clicks.filter((c) => !c.sub).map((c) => c.t + L()), yMin: -100, yMax };
    view = "result";
    big.innerHTML = `${E.attempt} ${a.pass ? statusHtml("pass", E.passed) : statusHtml("miss", E.failed)}`;
    subLine.textContent = E.yourTake;
    $("[data-out]").innerHTML = attemptHtml(a, perSegment ? ex.segments[0].bpm! : bpm(), vs.nearMissMargin);
  };

  const start = async () => {
    if (running) return stop(false);
    if (!isSetUp(app)) return void (location.hash = "#/gitarre");
    if (!engine.state.open) return void row.render();
    await engine.resume();
    const ctx = engine.ctx!;
    plan = expandPlan(ex, ctx.currentTime + 0.3, bpm(), $<HTMLInputElement>("[data-sub]").checked ? 2 : 1);
    ws = windowSamplesFor(engine.state.sampleRate, lowestHz(ex, s.a4));
    const mask = s.inputType === "mic" && s.bleed ? bleedMask(plan.clicks.map((c) => c.t), s.bleed, ws / engine.state.sampleRate) : undefined;
    notes = [];
    graded = plan.slots.map(() => null);
    $("[data-out]").innerHTML = "";
    const p = plan;
    live = startLive({
      windowSamples: ws,
      floorRms: s.floorRms!,
      isMasked: mask,
      refAt: (tt) => {
        const sl = p.slots.find((x) => tt >= x.start + L() && tt < x.end + L());
        return sl ? { hz: midiToHz(itemMidi(sl.item), s.a4) } : null;
      },
      onNote: (n) => {
        notes.push(n);
        gradeNow(n);
      },
    });
    player = playClicks(ctx, fromList(p.clicks), () => app.ping?.());
    running = true;
    view = "live";
    renderChips();
    $("[data-go]").innerHTML = `${E.cancel} ${kbd("Space")}`;
    // finish once the last note had time to end (> 60 ms of silence, plus the window). A timer, not the drawing
    // loop: browsers pause drawing in background tabs, and the attempt must still end.
    const endAt = p.end + L() + P.dropSec.value + ws / engine.state.sampleRate + 0.2;
    finishTimer = setInterval(() => running && engine.now > endAt && plan === p && stop(true), 100);
  };
  $("[data-go]").addEventListener("click", () => void start());
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== "Space" || e.repeat || (e.target as HTMLElement)?.closest?.("input, select, button, summary, a")) return;
    e.preventDefault();
    void start();
  };
  window.addEventListener("keydown", onKey);
  app.onHold?.((held) => held && running && stop(false));

  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (view === "example") return drawCurve(curveEl, exampleCurve(ex, perSegment ? ex.bpm.default : bpm()));
    if (view === "result" && resultCurve) return drawCurve(curveEl, resultCurve);
    if (!live || !plan) return;
    row.pitch(live.lastFrame);
    const now = engine.now, heard = now - L();
    const beats = plan.clicks.filter((c) => !c.sub);
    const next = beats.findIndex((c) => c.t > heard), bi = (next < 0 ? beats.length : next) - 1;
    const cur = bi >= 0 ? beats[bi] : null, inBar = bi >= 0 ? bi % bpb : -1;
    $("[data-beats]").querySelectorAll("span").forEach((b, i) => (b.className = i === inBar ? (cur?.countIn ? "in" : "on") : ""));
    const sl = plan.slots.find((x) => heard >= x.start && heard < x.end);
    if (!cur) {
      big.textContent = describeItem(firstItem);
      subLine.textContent = E.idleSub(plan.slots[0].bpm);
    } else if (cur.countIn) {
      const nxt = plan.slots.find((x) => x.start > heard);
      big.textContent = E.countIn(inBar + 1, bpb);
      subLine.textContent = nxt ? `${E.then}: ${describeItem(nxt.item)}${perSegment ? ` · ${cur.bpm} BPM` : ""}` : "";
    } else if (sl) {
      const beat = Math.floor((heard - sl.start) / sl.spb), it = sl.item, T = E.todo;
      big.textContent = `${E.noteOf(sl.index + 1, plan.slots.length)} · ${describeItem(it)}`;
      subLine.textContent = it.bend ? (it.releaseBeat !== undefined && beat >= it.releaseBeat ? T.release : beat === 0 ? T.bendUp : T.bendHold)
        : it.split !== undefined ? (beat < it.split ? T.straight : T.nowVibrato)
        : it.onsetBeat !== undefined ? (beat < it.onsetBeat ? T.straightShort : T.vibratoNow)
        : beat === 0 ? T.attack : T.hold;
    } else if (heard < plan.end) {
      big.textContent = E.rest;
      subLine.textContent = E.restSub;
    } else {
      big.textContent = E.evaluating;
      subLine.textContent = "";
    }
    drawCurve(curveEl, { t0: now - VIEW_SEC, t1: now, points: live.points, yMin: -100, yMax, windows: windowsOf(plan, (i) => (graded[i] ? worst(graded[i]!.checks) : "wait")), clicks: beats.map((c) => c.t + L()) });
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey);
    stop(false);
    row.destroy();
    engine.close(); // the shared input keeps the device for the next page during its grace period
  };
};
