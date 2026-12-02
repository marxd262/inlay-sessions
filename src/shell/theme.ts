import { faviconHref } from "./logo";

import type { Theme } from "./types";

export type { Theme } from "./types";

/** "system" follows prefers-color-scheme; light/dark pin the design via data-theme on <html>. */
export function applyTheme(theme: Theme): void {
  setFavicon();
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

/** The tab icon: the pearl inlay, the same in every design. */
function setFavicon(): void {
  if (typeof document === "undefined") return;
  let link = document.head.querySelector<HTMLLinkElement>(`link[rel="icon"]`);
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    document.head.append(link);
  }
  link.href = faviconHref();
}
