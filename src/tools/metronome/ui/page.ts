// The metronome page. Task 5 of the Phase 5 plan builds it out; for now: back link, title and the three modes.
import { ICON } from "../../../shared/icons";
import type { ToolCtx } from "../../../shell/types";
import type { MetronomeState, Mode } from "../data";
import { t } from "./i18n";

/** The mark: a metronome's pendulum over its base. */
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6l4 18H5z"/><path d="M12 17l5-10"/></svg>`;
export const logoMark = (size: number) => MARK.replace("<svg ", `<svg width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false" `);

export type App = Pick<ToolCtx<MetronomeState>, "state" | "shared" | "save"> & Partial<Omit<ToolCtx<MetronomeState>, "state" | "shared" | "save">>;
const ROUTE: Record<Mode, string> = { metronom: "#/metronome", ramp: "#/metronome/ramp", practice: "#/metronome/practice" };

export const metronomePage = (mode: Mode) => (root: HTMLElement, _app: App): (() => void) | void => {
  const T = t();
  root.innerHTML = `<a class="back" href="#/">${ICON.arrowLeft} ${T.shellName}</a>
    <h1 class="wordmark">${logoMark(24)}${T.toolName}</h1>
    <nav class="tabs" aria-label="${T.modesLabel}">${(Object.keys(ROUTE) as Mode[]).map((m) => `<a href="${ROUTE[m]}"${m === mode ? ' aria-current="page"' : ""}>${T.modes[m]}</a>`).join("")}</nav>`;
};
