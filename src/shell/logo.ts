// The Inlay Sessions mark: a pearl dot like a fret inlay (placeholder until a real logo is designed).
import mark from "./inlay-mark.svg?raw";
import type { Theme } from "./types";

/** The pearl blue of the design: light and dark shade (see --accent in styles.css). */
const ACCENT = { light: "#2a6db3", dark: "#7cb6f2" };
const svg = mark.trim();

/** The mark in the accent colour at `size` px. */
export function logoMark(size: number): string {
  return svg.replace('width="512" height="512"', `width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false"`);
}

/** The favicon in pearl blue: by the system's scheme for "system", fixed for a chosen design. */
export function faviconHref(theme: Theme): string {
  const icon =
    theme === "system"
      ? svg.replace('fill="currentColor"', 'class="m"').replace("<circle", `<style>.m{fill:${ACCENT.light}}@media (prefers-color-scheme: dark){.m{fill:${ACCENT.dark}}}</style><circle`)
      : svg.replace('fill="currentColor"', `fill="${ACCENT[theme]}"`);
  return `data:image/svg+xml,${encodeURIComponent(icon.replace(' width="512" height="512"', ""))}`; // no fixed size: the icon scales to the tab
}
