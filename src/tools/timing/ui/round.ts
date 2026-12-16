// One round of the Grundbeat or a pause exercise: head, bar strip, stage, raster, result. While the click is silent
// nothing on screen moves (any motion would be a beat to follow), and the tool bar's times are covered (quiet).
import { ctxToPerfMs } from "../../../shared/clicks/clock";
import { esc, kbd } from "../../../shared/fmt";
import { ICON } from "../../../shared/icons";
import { type Click, type ClickPlayer, fromList, playClicks } from "../../../shared/measure/clicks";
import { engine } from "../../../shared/measure/engine";
import { createFrameAnalyzer } from "../../../shared/measure/tracker";
import { inputRow, isSetUp, threshold } from "../../../shared/measure/ui/input-ui";
import { quickListOpen, stepper } from "../../../shared/stepper";
import type { App, Page } from "../app";
import { BPM, clampBpm, EXERCISES, type ExId, type Exercise, type Input, type Plan, planOf, TOL_MS } from "../core/plan";
import { type GrundResult, match, passCount, type PResult, refFor, scoreGrund, scoreP } from "../core/score";
import { handStrokes, strokeDetector } from "../core/strokes";
import type { Run } from "../data";
import { rasterSvg, rulerSvg } from "./draw";
import { inARow, PASS_COUNT, runsOf } from "./home";
import { t, tx } from "./i18n";

/** Where the page gets its own AudioContext (mouse and keys); tests swap it. */
export const roundDeps = { audio: (): AudioContext => new AudioContext() };

const INPUTS: Input[] = ["guitar", "mouse", "keys"];
const LEAD_SEC = 0.3; // from Start to the first count-in click

type Round = {
  plan: Plan; input: Input; bpm: number; ctx: AudioContext; strokes: number[];
  /** performance.now() ms minus AudioContext ms: hand strokes come on the first clock, the plan is on the second. */
  k: number; endMs: number; done: boolean; result: GrundResult | PResult | null;
};

const legendHtml = (p: boolean) => {
  const L = t().legend, dot = (c: string) => `<svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="3" style="fill:var(${c})"/></svg>`;
  const box = (c: string) => `<svg width="14" height="10" aria-hidden="true"><rect width="14" height="10" style="fill:var(${c})"/></svg>`;
  return `<div class="legend"><span>${dot("--text2")}${L.withClick}</span>${p ? `<span>${dot("--accent")}${L.noClick}</span><span>${box("--raised")}${L.pause}</span>` : ""}<span>${box("--band")}${L.band}</span><span><svg width="16" height="10" aria-hidden="true"><line x1="0" x2="16" y1="5" y2="5" style="stroke:var(--text2);stroke-dasharray:3 3"/></svg>${L.exact}</span></div>`;
};
const stat = (label: string, fig: string, sub: string) => `<div class="stat"><span class="stat-label">${label}</span><span class="stat-fig">${fig}</span><span class="stat-sub">${sub}</span></div>`;
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v))}`;

function mountRound(root: HTMLElement, app: App, ex: Exercise): () => void {
  const T = t(), R = T.round, st = app.state, cal = app.shared.settings.calibration, isP = ex.id !== "grund";
  const input = () => st.settings.input, bpm = () => st.settings.bpm;
  const bars = planOf(ex, BPM.default, 0).bars;
  root.innerHTML = `<a class="back" href="#/timing">${ICON.arrowLeft} ${T.toolName}</a>
    <h1>${ex.step ? `<span class="tm-step">${ex.step}</span> ` : ""}${esc(tx(ex.title))}</h1>
    <div class="head">
      <div class="fields-bar" data-fields>
        <div class="field"><span class="field-title" id="tm-input">${R.input}</span><span class="inseg" role="group" aria-labelledby="tm-input" data-input-mode>${INPUTS.map((i) => `<button type="button" data-mode="${i}">${T.inputs[i]}</button>`).join("")}</span></div>
        ${isP ? `<div class="field"><label for="tm-rule">${R.count}</label><select id="tm-rule" data-rule><option value="row">${R.inRow(PASS_COUNT)}</option><option value="total">${R.inTotal(PASS_COUNT)}</option></select></div>` : ""}
      </div>
      <div class="meter-row"><span class="tm-ref" data-ref></span></div>
      <div class="meter-row" data-input></div>
    </div>
    <div class="tm-bars" data-bars>${bars.map((b) => `<div class="${b}">${b === "in" ? R.strip.in : b === "rest" ? R.strip.rest : "<i></i><i></i><i></i><i></i>"}</div>`).join("")}</div>
    <div class="stage" aria-live="polite"><div class="big" data-big></div><div class="sub" data-sub></div></div>
    <div class="beats-row"><div class="beats" data-beats aria-hidden="true"><span></span><span></span><span></span><span></span></div><div class="pass-count" data-count></div></div>
    <div class="tm-raster-box" data-raster></div>
    ${legendHtml(isP)}
    <div data-ruler></div>
    <div class="tm-result" data-result></div>
    <p class="instr" data-msg></p>
    <div class="actions"><button type="button" class="primary" data-go></button></div>
    <p class="instr">${isP ? `${R.goal(TOL_MS.value)}*` : R.grundGoal}</p>${isP ? `<p class="foot">${R.unvFoot}</p>` : ""}`;
  const $ = <E extends HTMLElement = HTMLElement>(s: string) => root.querySelector<E>(s)!;

  const tempo = stepper({ id: "tm-bpm", label: R.tempo, value: bpm(), clamp: clampBpm, steps: [1, 5], range: { min: BPM.min, max: BPM.max }, onChange: (v) => {
    abort(); // a round is played at one tempo
    st.settings.bpm = v;
    app.save();
    showRef();
    forget();
  } });
  tempo.el.dataset.field = "bpm";
  $("[data-fields]").prepend(tempo.el);

  let round: Round | null = null, player: ClickPlayer | null = null, timer: ReturnType<typeof setInterval> | undefined, raf = 0;
  let stopStrokes: (() => void) | null = null, ownCtx: AudioContext | null = null, row: ReturnType<typeof inputRow> | null = null, gone = false;
  const running = () => !!round && !round.done;
  const shown = new Map<string, string>(); // innerHTML last written per element, so a still screen is not rewritten

  const set = (sel: string, html: string) => {
    if (shown.get(sel) === html) return;
    shown.set(sel, html);
    $(sel).innerHTML = html;
  };
  const todayRef = () => refFor(st.runs, input(), bpm(), Date.now());
  function showRef() {
    const r = todayRef();
    $("[data-ref]").innerHTML = !isP ? R.inputLine(T.inputs[input()])
      : r ? R.refToday(T.lage(r.mean), r.sd, r.bpm) : `${R.refOwn} · <a href="#/timing/grundbeat">${R.refLink}</a>`;
  }
  function showMsg() {
    const g = input() === "guitar";
    $("[data-msg]").innerHTML = !g ? "" : cal.inputType === "mic" ? R.mic : isSetUp(app) && cal.latencySec === null ? `${R.noLatency} <a href="#/gitarre">${R.measureLink}</a>` : "";
  }
  function showInput() {
    for (const b of root.querySelectorAll<HTMLElement>("[data-mode]")) b.setAttribute("aria-pressed", String(b.dataset.mode === input()));
    row?.destroy();
    row = null;
    $("[data-input]").innerHTML = "";
    $("[data-input]").hidden = input() !== "guitar";
    if (input() === "guitar") row = inputRow($("[data-input]"), app, () => showMsg());
    showRef();
    showMsg();
  }
  const showCount = () => {
    if (!isP) return;
    const k = Math.min(passCount(runsOf(st, ex.id), inARow(st, ex.id)), PASS_COUNT);
    $("[data-count]").innerHTML = `<span class="pips">${Array.from({ length: PASS_COUNT }, (_, i) => `<span class="${i < k ? "on" : ""}"></span>`).join("")}</span>${R.passCount(k, PASS_COUNT, inARow(st, ex.id))}`;
  };
  const showGo = () => ($("[data-go]").innerHTML = running() ? `${R.stop} ${kbd("Space")}` : round?.done ? `${R.again} ${kbd("R")}` : `${R.start} ${kbd("Space")}`);

  /** Strokes on the plan's clock (AudioContext ms). */
  const strokesOf = (r: Round) => (r.input === "guitar" ? r.strokes : r.strokes.map((s) => s - r.k));

  function release() {
    clearInterval(timer);
    player?.stop();
    player = null;
    stopStrokes?.();
    stopStrokes = null;
    app.quiet?.(false);
    app.pauseTracking?.();
    $("[data-input]").style.visibility = "";
  }
  /** A finished round's result belongs to its tempo and input: another one clears it. */
  function forget() {
    if (!round?.done) return;
    round = null;
    $("[data-result]").innerHTML = "";
    $("[data-ruler]").innerHTML = "";
    idle();
  }
  function abort() {
    if (!running()) return;
    release();
    round = null;
    shown.clear();
    idle();
  }
  function finish() {
    const r = round!;
    release();
    r.done = true;
    const strokes = strokesOf(r);
    if (isP) {
      const res = scoreP(r.plan, strokes, refFor(st.runs, r.input, r.bpm, Date.now()));
      r.result = res;
      st.runs.push(run(r, res.offs, res.ref, res.ownRef, res.pass));
    } else {
      const res = scoreGrund(r.plan, strokes);
      r.result = res;
      st.runs.push(run(r, res.offs, res.ref, false, null));
    }
    app.save();
    clearLive();
    showResult();
    showCount();
    showRef();
    showGo();
  }
  const run = (r: Round, offs: (number | null)[], ref: Run["ref"], ownRef: boolean, pass: boolean | null): Run => ({
    ts: Date.now(), ex: ex.id, bpm: r.bpm, input: r.input, offs: offs.map((o) => (o === null ? null : Math.round(o * 10) / 10)), ref, ownRef, pass,
  });

  function start() {
    if (running()) return abort();
    const inp = input();
    if (inp === "guitar") {
      if (!isSetUp(app)) return void (location.hash = "#/gitarre");
      if (!engine.state.open) return void row?.render();
    }
    const ctx = inp === "guitar" ? engine.ctx! : (ownCtx ??= roundDeps.audio());
    void ctx.resume();
    const t0 = ctx.currentTime + LEAD_SEC, plan = planOf(ex, bpm(), t0 * 1000);
    const r: Round = { plan, input: inp, bpm: bpm(), ctx, strokes: [], k: ctxToPerfMs(ctx, t0) - t0 * 1000, endMs: plan.beats.at(-1)!.t + plan.spb, done: false, result: null };
    round = r;
    const clicks: Click[] = [...plan.countIn, ...plan.beats].filter((b) => b.click).map((b) => ({ t: b.t / 1000, accent: b.k === 0, countIn: b.bar === 0, sub: false, bpm: bpm() }));
    player = playClicks(ctx, fromList(clicks), (c) => {
      // the output timestamp is real only once the output runs, and its latency may settle: map again at every click
      r.k = ctxToPerfMs(ctx, c.t) - c.t * 1000;
      app.ping?.();
    });
    if (inp === "guitar") {
      const fa = createFrameAnalyzer({ sampleRate: engine.state.sampleRate });
      const push = strokeDetector({ thr: threshold(cal.floorRms!), latencySec: cal.latencySec ?? 0, onStroke: (ms) => r.strokes.push(ms) });
      stopStrokes = engine.onChunk((c) => fa.push(c.samples, c.frame, push));
    } else stopStrokes = handStrokes(root, inp, (ms) => r.strokes.push(ms));
    // a timer, not the drawing loop: browsers pause drawing in background tabs, and the round must still end
    let pinged = 0;
    timer = setInterval(() => {
      if (!running() || round !== r) return;
      // the silence is practice too: a pause longer than the tracker's idle limit must not end the phase
      if (performance.now() - pinged >= 1000) (app.ping?.(), (pinged = performance.now()));
      if (r.ctx.currentTime * 1000 > r.endMs) finish();
    }, 100);
    app.quiet?.(true);
    $("[data-input]").style.visibility = "hidden";
    $("[data-result]").innerHTML = "";
    $("[data-ruler]").innerHTML = "";
    shown.clear();
    showGo();
  }

  /** Strip and beat dots back to rest: after a round nothing claims to be current. */
  function clearLive() {
    for (const d of $("[data-bars]").children) d.classList.remove("now", "done");
    for (const i of $("[data-bars]").querySelectorAll("i")) i.classList.remove("on");
    for (const s of $("[data-beats]").children) s.classList.remove("on", "in");
  }
  function idle() {
    if (round?.done) return;
    $("[data-big]").textContent = R.stage.ready;
    $("[data-sub]").textContent = R.idle[input()];
    set("[data-raster]", rasterSvg({ width: $("[data-raster]").clientWidth, plan: planOf(ex, bpm(), 0), offs: [], ref: todayRef() ?? { mean: 0, sd: 0 }, reveal: false }));
    clearLive();
    showGo();
  }

  function showResult() {
    const r = round!, res = r.result!, D = T;
    const width = $("[data-raster]").clientWidth;
    if (!isP) {
      const g = res as GrundResult, got = g.offs.filter((o): o is number => o !== null);
      const ref = g.ref ?? { mean: got.length ? got.reduce((a, b) => a + b, 0) / got.length : 0, sd: 0 };
      $("[data-big]").textContent = R.stage.mirror;
      $("[data-sub]").textContent = "";
      set("[data-raster]", rasterSvg({ width, plan: r.plan, offs: g.offs, ref, reveal: true }));
      if (!g.ref) return void ($("[data-result]").innerHTML = `<p class="verdict">${D.grund.tooFew(g.found, g.total)}</p>`);
      $("[data-ruler]").innerHTML = rulerSvg({ width, offs: g.offs, ref: g.ref });
      $("[data-result]").innerHTML = `<div class="stats-row">${stat(D.grund.lage[0], esc(T.lage(g.ref.mean)), D.grund.lage[1])}${stat(D.grund.spread[0], `±${Math.round(g.ref.sd)} ms`, D.grund.spread[1])}${stat(D.grund.strokes[0], `${g.found}/${g.total}`, D.grund.strokes[1])}${stat(D.grund.ref[0], `${clampBpm(r.bpm - 15)}–${clampBpm(r.bpm + 15)}`, D.grund.ref[1])}</div><p class="verdict">${D.grund.verdict}</p>`;
      return;
    }
    const p = res as PResult, P = D.p;
    $("[data-big]").textContent = R.stage.over;
    $("[data-sub]").textContent = "";
    const reentries = p.pauses.map((x) => ({ i: x.beats.at(-1)! + 1, v: x.reentry }));
    set("[data-raster]", rasterSvg({ width, plan: r.plan, offs: p.offs, ref: p.ref, reveal: true, reentries }));
    const bad = p.pauses.filter((x) => x.reentry === null || Math.abs(x.reentry) > TOL_MS.value).length;
    $("[data-result]").innerHTML = `<div class="tm-pauses">${P.reentry} ${p.pauses.map((x, i) => `<span>${P.pause(i + 1)} <b class="${x.reentry !== null && Math.abs(x.reentry) <= TOL_MS.value ? "ok" : "bad"}">${x.reentry === null ? P.none : `${signed(x.reentry)} ms`}</b></span>`).join("")}</div>
      <div class="stats-row">${stat(P.tempo, p.tempo === null ? "–" : T.num(p.tempo, 1), p.lean ? P.tempoSub(r.bpm, p.lean) : "")}${stat(P.worst, p.worst === null ? "–" : `${signed(p.worst)} ms`, P.worstSub(p.ownRef))}${stat(P.strokes[0], `${p.found}/${p.total}`, P.strokes[1])}</div>
      <p class="verdict">${p.pass ? P.passed(TOL_MS.value) : P.failed(bad, p.pauses.length, TOL_MS.value)}</p>`;
  }

  /** The live picture: only while the click sounds does anything move. */
  function draw() {
    const r = round;
    if (!r || r.done) return;
    const now = r.ctx.currentTime * 1000, all = [...r.plan.countIn, ...r.plan.beats];
    let cur: (typeof all)[number] | undefined;
    for (const b of all) if (b.t <= now) cur = b;
    const kind = cur ? r.plan.bars[cur.bar] : "in";
    if (kind === "rest") {
      set("[data-big]", R.stage.rest);
      set("[data-sub]", R.stage.keepGoing);
      return; // a still screen: no beat, no bar, no dot
    }
    set("[data-big]", kind === "in" ? R.stage.countIn : R.stage.click);
    set("[data-sub]", "");
    [...$("[data-bars]").children].forEach((d, n) => {
      d.classList.toggle("now", !!cur && cur.bar === n);
      d.classList.toggle("done", !!cur && n < cur.bar && r.plan.bars[n] === "click");
      d.querySelectorAll("i").forEach((i, q) => i.classList.toggle("on", !!cur && cur.bar === n && q <= cur.k));
    });
    [...$("[data-beats]").children].forEach((s, q) => s.className = cur && cur.k === q ? (kind === "in" ? "in" : "on") : "");
    const strokes = strokesOf(r).filter((s) => s <= now), offs = match(r.plan, strokes);
    // only beats already sounded show a dot; the ones ahead have no stroke yet
    const live = offs.map((o, i) => (r.plan.beats[i].t <= now + r.plan.spb / 2 ? o : null));
    set("[data-raster]", rasterSvg({ width: $("[data-raster]").clientWidth, plan: r.plan, offs: live, ref: todayRef() ?? { mean: 0, sd: 0 }, reveal: false }));
  }
  const loop = () => {
    raf = requestAnimationFrame(loop);
    draw();
  };

  // head
  root.querySelector("[data-input-mode]")!.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-mode]");
    if (!b || b.dataset.mode === input()) return;
    abort();
    st.settings.input = b.dataset.mode as Input;
    app.save();
    showInput();
    forget();
    idle();
  });
  const rule = root.querySelector<HTMLSelectElement>("[data-rule]");
  if (rule) {
    rule.value = inARow(st, ex.id) ? "row" : "total";
    rule.addEventListener("change", () => {
      st.settings.inARow[ex.id] = rule.value === "row";
      app.save();
      showCount();
    });
  }
  $("[data-go]").addEventListener("click", () => start());
  const onKey = (e: KeyboardEvent) => {
    // as the metronome: Space works on a focused button too (the tempo stepper's), only fields keep their keys
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || quickListOpen() || (e.target as HTMLElement)?.closest?.("input, select, textarea")) return;
    if (e.code === "Space" || e.key === " ") {
      e.preventDefault();
      start();
    } else if ((e.key === "r" || e.key === "R") && round?.done) start();
  };
  window.addEventListener("keydown", onKey);
  app.onHold?.((held) => held && abort());

  showInput();
  showCount();
  idle();
  raf = requestAnimationFrame(loop);
  return () => {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey);
    abort();
    row?.destroy();
    void ownCtx?.close();
    engine.close(); // also after switching away from the guitar; the shared input keeps the device for its grace period
  };
}

export const grundPage: Page = (root, app) => mountRound(root, app, EXERCISES.grund);
export const exercisePage: Page = (root, app, id) => {
  const ex = id && id !== "grund" && Object.hasOwn(EXERCISES, id) ? EXERCISES[id as ExId] : null;
  if (!ex) return void (root.innerHTML = `<a class="back" href="#/timing">${ICON.arrowLeft} ${t().toolName}</a><p>${t().round.unknown}</p>`);
  return mountRound(root, app, ex);
};
