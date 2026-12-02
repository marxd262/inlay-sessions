// The Inlay Sessions mark: a mother-of-pearl disc like a fret inlay.
import mark from "./inlay-mark.svg?raw";
import { pearlPattern } from "../shared/pearl";

const svg = mark.trim();

/** The mark at `size` px; the stylesheet paints it pearl (--pearl) and draws its rim. */
export function logoMark(size: number): string {
  return svg.replace('width="512" height="512"', `width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false"`);
}

/** The tab icon: the same pearl inlay, self-contained (a tab has no page around it), the same in every design. */
export function faviconHref(): string {
  const icon = svg
    .replace(' width="512" height="512"', "") // no fixed size: the icon scales to the tab
    .replace("><circle", `><defs>${pearlPattern("p")}</defs><circle`)
    .replace('fill="currentColor"', 'fill="url(#p)"')
    .replace('class="rim"', 'stroke="rgba(23,23,23,0.28)"');
  return `data:image/svg+xml,${encodeURIComponent(icon)}`;
}
