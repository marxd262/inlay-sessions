// Mother of pearl, option B of the pearl study (2026-12-02): fractal noise mapped to soft pastel over white, like a
// fret inlay. Drawn, not a photo. Used for the logos (a fill or stroke of url(#inlay-pearl), set by the stylesheet
// through --pearl), the tab icon and the fretboard's inlays.

export const PEARL = "inlay-pearl";
/** A deeper nacre for light designs, where the white one would vanish into the page. */
export const PEARL_DEEP = "inlay-pearl-deep";

/** The colour matrix that turns noise into nacre: mostly white with soft pink, mint and blue (20 values). */
export function nacreValues(deep = false): string {
  // the "stronger" step of the A/B: the pastel shows at 24 px; deep: balanced channels (a weaker green turns it
  // lilac), darker, to read on white
  const [s, sg, r, g, b] = deep ? [0.55, 0.55, 0.38, 0.42, 0.44] : [0.5, 0.44, 0.64, 0.67, 0.65];
  return `${s} 0 0 0 ${r}  0 ${sg} 0 0 ${g}  0 0 ${s} 0 ${b}  0 0 0 0 1`;
}

/** The noise of a 64-unit tile as nacre; freq sets the size of the patches. */
export function nacreFilter(id: string, freq: string, deep = false): string {
  return `<filter id="${id}" x="0" y="0" width="64" height="64" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">`
    + `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="7"/>`
    + `<feColorMatrix type="matrix" values="${nacreValues(deep)}"/></filter>`;
}

/** A pearl paint: a 64-unit tile of nacre, to be used as fill or stroke url(#id). */
export function pearlPattern(id: string, freq = "0.05 0.032", deep = false): string {
  return `${nacreFilter(`${id}-n`, freq, deep)}<pattern id="${id}" patternUnits="userSpaceOnUse" width="64" height="64"><rect width="64" height="64" filter="url(#${id}-n)"/></pattern>`;
}

/** The nacre as an image, for HTML surfaces (a button cannot be filled with an SVG pattern): larger, softer patches. */
export function pearlImage(): string {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 64" width="240" height="64" preserveAspectRatio="xMidYMid slice">'
    + nacreFilter("n", "0.012 0.03").replace('numOctaves="3"', 'numOctaves="2"').replace(/width="64" height="64"/, 'width="240" height="64"')
    + '<rect width="240" height="64" filter="url(#n)"/></svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** One hidden set of pearl paints for the whole page, so any inline logo can use them, and --pearl-img for the
 * buttons. Returns its removal. */
export function mountPearlDefs(): () => void {
  if (typeof document === "undefined") return () => {};
  let el = document.querySelector<SVGSVGElement>("svg[data-pearl-defs]");
  if (!el) {
    document.body.insertAdjacentHTML("afterbegin", `<svg data-pearl-defs aria-hidden="true" focusable="false" width="0" height="0" style="position:absolute"><defs>${pearlPattern(PEARL)}${pearlPattern(PEARL_DEEP, "0.05 0.032", true)}</defs></svg>`);
    el = document.querySelector<SVGSVGElement>("svg[data-pearl-defs]")!;
  }
  const mounted = el, root = document.documentElement;
  root.style.setProperty("--pearl-img", pearlImage());
  return () => {
    mounted.remove();
    root.style.removeProperty("--pearl-img");
  };
}
