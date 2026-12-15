// Start page: the Grundbeat card with today's reference per input, the pause series with progress, the practice time.
import { esc } from "../../../shared/fmt";
import { ICON } from "../../../shared/icons";
import type { App, Page } from "../app";
import { EXERCISES, type Input, P_IDS } from "../core/plan";
import { passCount, refFor } from "../core/score";
import type { TimingState } from "../data";
import { t, tx } from "./i18n";
import { logoMark } from "./logo";

const PASS_COUNT = 3;
export const runsOf = (st: TimingState, id: string) => st.runs.filter((r) => r.ex === id);
export const inARow = (st: TimingState, id: string) => st.settings.inARow[id] ?? true;
export const passed = (st: TimingState, id: string) => passCount(runsOf(st, id), inARow(st, id)) >= PASS_COUNT;
export { PASS_COUNT };

export const homePage: Page = (root, app: App) => {
  const T = t(), H = T.home, st = app.state, now = Date.now();
  const refs = (["guitar", "mouse", "keys"] as Input[]).map((inp) => {
    // today's newest Grundbeat with this input, at any tempo: the card says where it was measured
    const last = st.runs.filter((r) => r.ex === "grund" && r.input === inp && r.ref).at(-1);
    const r = last ? refFor(st.runs, inp, last.bpm, now) : null;
    return `<li><span>${T.inputs[inp]}</span> ${r ? `<span class="mono">${esc(T.lage(r.mean))} ±${Math.round(r.sd)} ms · ${r.bpm} BPM</span>` : `<span class="tm-none">${H.notToday}</span>`}</li>`;
  });
  root.innerHTML = `
    <a class="back" href="#/">${ICON.arrowLeft} ${T.shellName}</a>
    <header class="home-head"><h1 class="wordmark">${logoMark(24)}${T.toolName}</h1></header>
    <div class="lede-row"><p class="lede">${H.lede}</p></div>
    <nav class="tools">
      <a class="tool tool-lead" href="#/timing/grundbeat"><span class="tool-head"><h2>${tx(EXERCISES.grund.title)}</h2><span class="tool-go">${ICON.arrowRight}</span></span>
        <p>${H.grundText}</p><ul class="tm-refs">${refs.join("")}</ul></a>
    </nav>
    <h2>${H.series}</h2>
    <div class="tools list">${P_IDS.map((id) => {
      const ex = EXERCISES[id], runs = runsOf(st, id), k = passCount(runs, inARow(st, id));
      const done = k >= PASS_COUNT, lastPass = runs.filter((r) => r.pass).at(-1);
      return `<a class="tool" href="#/timing/uebung/${id}"><span class="step">${ex.step}</span><h3>${esc(tx(ex.title))}</h3>
        <span class="tool-meta"><span>${H.bars(ex.click, ex.rest, ex.times)}</span><span>${done && lastPass ? H.passedAt(lastPass.bpm) : H.progress(Math.min(k, PASS_COUNT), PASS_COUNT, inARow(st, id))}</span></span></a>`;
    }).join("")}</div>
    <section class="practice" data-practice></section>`;
  app.practiceView?.(root.querySelector<HTMLElement>("[data-practice]")!);
};
