// Start page: back to Inlay Sessions, the three areas as cards that each end in a piece of that area, "Up next" with
// the next open exercise and its passing example, and this tool's practice time of the week.
import { engine } from "../../../shared/measure/engine";
import { isSetUp } from "../../../shared/measure/ui/input-ui";
import { drawCurve } from "../../../shared/measure/ui/live";
import { dayStart, type Interval, totalsByTool } from "../../../shell/practice";
import { ICON } from "../../../shared/icons";
import { AREAS, type App, type Page } from "../app";
import { EXERCISES } from "../exercises/config";
import { passCount } from "../exercises/grade";
import { exampleCurve } from "./explain";
import { attemptsOf, goalLine, inARow, ORDER, unvFoot } from "./exercises";
import { durationText, esc, kbd } from "./fmt";
import { t, tx } from "./i18n";
import { logoMark } from "./logo";
import { dayBars, lastDays, sumMs, toolSplit } from "./practice-view";

const TOOL_ROUTES = ["uebungen", "frei", "fortschritt"];
const icon = (d: string) => `<svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const TOOL_ICONS: Record<string, string> = {
  uebungen: icon(`<path d="M7 17.5h6l-2.5-14h-1z"/><path d="M5.5 17.5h9M10 12l4-6"/>`),
  frei: icon(`<path d="M2.5 10c1.5-5 3-5 4.5 0s3 5 4.5 0 3-5 4.5 0 1.5 2.5 1.5 2.5"/>`),
  fortschritt: icon(`<path d="M3.5 16.5h13M6 13.5v-3M10 13.5v-7M14 13.5v-5"/>`),
};

/** This tool's entries of the shared practice log, with the area alone as tool ("vibrato.frei" → "frei"). */
export const vibratoLog = (app: App): Interval[] =>
  app.shared.practice.log.filter((i) => i.tool.startsWith("vibrato.")).map((i) => ({ ...i, tool: i.tool.slice("vibrato.".length) }));

export const homePage: Page = (root, app) => {
  const T = t(), H = T.home;
  const now = Date.now();
  const log = vibratoLog(app);
  const passed = (id: string) => passCount(attemptsOf(app, id), inARow(app, id)) >= EXERCISES[id].passRule.count;
  const nextId = ORDER.find((id) => !passed(id));
  const today = sumMs(totalsByTool(log, dayStart(now), now + 1, AREAS));

  const piece = (r: string) => {
    if (r === "uebungen") {
      const cells = ORDER.map((id) => `<span class="${passed(id) ? "done" : attemptsOf(app, id).length ? "started" : ""}"></span>`).join("");
      const text = H.meta.uebungen(ORDER.filter(passed).length, ORDER.length);
      return `<span class="tool-piece piece-strip" role="img" aria-label="${text}" title="${text}">${cells}</span>`;
    }
    if (r === "frei") return `<span class="tool-piece"><span class="piece-text">${esc(isSetUp(app) ? H.meta.input(engine.state.deviceLabel || app.shared.settings.input.deviceLabel || T.guitar.defaultDevice) : H.meta.noInput)}</span></span>`;
    return `<span class="tool-piece"><span class="piece-text">${H.meta.fortschritt(durationText(today))}</span></span>`;
  };

  const next = nextId ? EXERCISES[nextId] : null;
  root.innerHTML = `
    <a class="back" href="#/">${ICON.arrowLeft} ${T.shellName}</a>
    <header class="home-head">
      <h1 class="wordmark">${logoMark(24)}${T.toolName}</h1>
    </header>
    <div class="lede-row"><p class="lede">${H.tagline}</p></div>
    <nav class="tools three" aria-label="${H.modes}">
      ${TOOL_ROUTES.map((r, i) => `<a class="tool mode-${r}${r === "uebungen" ? " tool-lead" : r === "fortschritt" ? " tool-quiet" : ""}" href="#/vibrato/${r}" aria-keyshortcuts="${i + 1}">
        <span class="tool-head">${TOOL_ICONS[r]}<h2>${H.tools[r][0]}</h2><span class="tool-go">${ICON.arrowRight}</span><span class="tool-key">${kbd(String(i + 1))}</span></span>
        <p>${H.tools[r][1]}</p>${piece(r)}</a>`).join("")}
    </nav>
    <section class="stand" aria-label="${H.next}">
      ${next && nextId ? `
        <div class="stand-meta"><span class="kicker">${H.next}</span><span class="name">${esc(next.step)} ${esc(tx(next.title))}</span>
          <span class="meta">${T.exercise.passCount(passCount(attemptsOf(app, nextId), inARow(app, nextId)), next.passRule.count, inARow(app, nextId))}</span></div>
        <p class="msg">${H.example}</p>
        <canvas class="curve" data-example role="img" aria-label="${H.example}"></canvas>
        <p class="stand-goal"><span class="msg">${H.goal}:</span> ${goalLine(next)}</p>${unvFoot(goalLine(next))}
        <div class="stand-cta">${isSetUp(app)
          ? `<a class="button primary" href="#/vibrato/uebung/${nextId}">${H.continue}</a>`
          : `<a class="button primary" href="#/gitarre">${H.setupAction}</a><span class="msg">${H.setupFirst}</span>`}</div>`
      : `<p>${H.allPassed}</p><div class="stand-cta"><a class="button primary" href="#/vibrato/uebungen">${H.tools.uebungen[0]}</a></div>`}
    </section>
    <section class="practice" data-practice></section>`;

  const days = lastDays(log, 7, now);
  const week = totalsByTool(log, days[0].from, now + 1, AREAS);
  root.querySelector<HTMLElement>("[data-practice]")!.innerHTML = `<div class="practice-head"><h3><a href="#/vibrato/fortschritt/zeit">${T.tracker.title}</a></h3>
    <span class="practice-sum">${T.tracker.today} <strong>${durationText(sumMs(days[6].totals))}</strong> · ${T.tracker.week} <strong>${durationText(sumMs(week))}</strong></span></div>
    ${dayBars(days)}<div class="split">${toolSplit(week)}</div>`;

  const canvas = root.querySelector<HTMLCanvasElement>("[data-example]");
  const draw = () => next && canvas && drawCurve(canvas, exampleCurve(next, next.bpm.default));
  const frame = requestAnimationFrame(draw);
  window.addEventListener("resize", draw);

  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || (e.target as HTMLElement)?.closest?.("input, select")) return;
    const r = TOOL_ROUTES[Number(e.key) - 1];
    if (r) location.hash = `#/vibrato/${r}`;
  };
  window.addEventListener("keydown", onKey);
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("resize", draw);
  };
};
