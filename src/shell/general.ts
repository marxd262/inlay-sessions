// "Allgemein": what belongs to every tool – practice time, its log, the guitar input and the data – under one head.
import { ICON } from "../shared/icons";
import { t } from "./i18n";

export type GeneralTab = "zeit" | "log" | "gitarre" | "daten";
const TABS: GeneralTab[] = ["zeit", "log", "gitarre", "daten"];

/** Way back, title and the four tabs; the open one is marked for screen readers. */
export function generalHead(active: GeneralTab): string {
  const g = t().general;
  return `<a class="back" href="#/">${ICON.arrowLeft} ${t().back}</a><h1>${g.title}</h1>
    <nav class="tabs" data-tabs>${TABS.map((k) => `<a href="#/${k}"${k === active ? ' aria-current="page"' : ""}>${g.tabs[k]}</a>`).join("")}</nav>`;
}
