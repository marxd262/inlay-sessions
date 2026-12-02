// Progress: Exercises (how the values develop) and this tool's practice time.
import { EXERCISES } from "../exercises/config";
import { passCount } from "../exercises/grade";
import { trendSeries, type Series } from "../exercises/trend";
import type { Page } from "../app";
import { attemptsOf, backLink, inARow, ORDER } from "./exercises";
import { esc, fmtRange, fmtValue, label } from "./fmt";
import { t, tx } from "./i18n";
import { statusHtml, unvTag } from "./result";

const TABS = [["ex", "#/vibrato/fortschritt"], ["time", "#/vibrato/fortschritt/zeit"]] as const;

export function header(active: (typeof TABS)[number][0]): string {
  const T = t().progress;
  const name = { ex: T.tabEx, time: T.tabTime };
  return `${backLink("#/vibrato", t().back)}<h1>${T.title}</h1>
    <nav class="tabs">${TABS.map(([k, href]) => `<a href="${href}"${k === active ? ' aria-current="page"' : ""}>${name[k]}</a>`).join("")}</nav>`;
}
const date = (ts: number) => new Date(ts).toLocaleDateString(t().locale, { day: "numeric", month: "numeric", year: "numeric" });
const dateTime = (ts: number) => new Date(ts).toLocaleString(t().locale, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

// ---------------------------------------------------------------------------------------------- Exercises

/** A small chart: the target as a band, one dot per run in its status colour. */
function trendSvg(s: Series): string {
  const W = 240, H = 72, pad = 6, pts = s.points;
  const vals = pts.map((p) => p.value);
  const lo0 = s.range.min ?? Math.min(...vals, (s.range.max ?? 0) * 0.5), hi0 = s.range.max ?? Math.max(...vals, (s.range.min ?? 0) * 1.5);
  const lo = Math.min(lo0, ...vals), hi = Math.max(hi0, ...vals), span = hi - lo || 1;
  const y = (v: number) => pad + (1 - (v - (lo - span * 0.1)) / (span * 1.2)) * (H - 2 * pad);
  const x = (i: number) => (pts.length < 2 ? W / 2 : pad + (i / (pts.length - 1)) * (W - 2 * pad));
  const bandTop = s.range.max !== undefined ? y(s.range.max) : 0, bandBot = s.range.min !== undefined ? y(s.range.min) : H;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <rect class="band" x="0" y="${bandTop}" width="${W}" height="${Math.max(1, bandBot - bandTop)}"/>
    ${pts.length > 1 ? `<polyline class="line" points="${pts.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")}"/>` : ""}
    ${pts.map((p, i) => `<circle class="pt-${p.status}" cx="${x(i)}" cy="${y(p.value)}" r="3.5"/>`).join("")}</svg>`;
}

export const progressPage: Page = (root, app) => {
  const T = t().progress, X = T.ex, E = t().exercise, margin = app.state.settings.nearMissMargin;
  const played = ORDER.filter((id) => attemptsOf(app, id).length);
  root.innerHTML = `${header("ex")}${played.length ? "" : `<div class="empty-state"><p class="empty">${X.empty}</p><a class="button primary" href="#/vibrato/uebungen">${T.emptyAction}</a></div>`}
    <div>${ORDER.map((id) => {
      const ex = EXERCISES[id], at = attemptsOf(app, id), k = passCount(at, inARow(app, id)), n = ex.passRule.count;
      const pips = `<span class="pips">${Array.from({ length: n }, (_, i) => `<span class="${i < k ? "on" : ""}"></span>`).join("")}</span>`;
      const meta = at.length ? `${X.attempts(at.length)} · ${X.passed(at.filter((a) => a.pass).length)} · ${X.last(date(at[at.length - 1].ts))}` : X.notPlayed;
      const summary = `<span class="step">${esc(ex.step)}</span><span class="title">${esc(tx(ex.title))}</span><span>${pips}</span><span class="meta">${meta}</span>`;
      if (!at.length) return `<div class="exrow"><summary style="cursor:default">${summary}</summary></div>`;
      const series = trendSeries(ex, at, margin);
      const recent = [...at].reverse().slice(0, 5);
      return `<details class="exrow"><summary>${summary}</summary><div class="exrow-body">
        <h3>${X.trendTitle}</h3><p class="msg">${X.trendNote}</p>
        <div class="trend-grid">${series.filter((s) => s.points.length).map((s) => {
          const lastP = s.points[s.points.length - 1];
          return `<div class="trend"><div class="trend-title"><span>${label(s.key)}${s.item?.label ? ` · ${esc(tx(s.item.label))}` : ""}</span><span class="tg">${esc(fmtRange(s.key, s.range, ex.bpm.default))}${unvTag(s.source)}</span></div>
            ${trendSvg(s)}<div class="trend-last">${esc(fmtValue(s.key, lastP.value))} · ${t().status[lastP.status]}</div></div>`;
        }).join("")}</div>
        <h3>${X.recent}</h3>
        <table><thead><tr>${X.cols.map((c, i) => `<th${i === 1 ? ' class="num"' : ""}>${c}</th>`).join("")}</tr></thead><tbody>
          ${recent.map((a) => `<tr><td>${dateTime(a.ts)}</td><td class="num">${a.bpm}</td><td>${a.pass ? statusHtml("pass", E.passed) : statusHtml("miss", E.failed)}</td><td>${esc(a.issue ?? t().issue.allIn)}</td></tr>`).join("")}
        </tbody></table>
        <p class="data-note"><a href="#/vibrato/uebung/${id}">${X.open} →</a></p></div></details>`;
    }).join("")}</div>`;
};

export const progressTimePage: Page = (root, app) => {
  root.innerHTML = header("time");
  const el = document.createElement("div");
  root.append(el);
  app.practiceView?.(el);
};
