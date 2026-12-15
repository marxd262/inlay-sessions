/** One line-icon family: 16-unit grid drawn at 18px, 1.5 stroke, in the current text colour. */
export const icon = (d: string, size = 18) =>
  `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICON = {
  arrowRight: icon(`<path d="M3 8h10M9 4l4 4-4 4"/>`),
  gear: icon(`<path d="M13.08 6.89 L14.94 7.12 L14.94 8.88 L13.08 9.11 L12.38 10.80 L13.53 12.29 L12.29 13.53 L10.80 12.38 L9.11 13.08 L8.88 14.94 L7.12 14.94 L6.89 13.08 L5.20 12.38 L3.71 13.53 L2.47 12.29 L3.62 10.80 L2.92 9.11 L1.06 8.88 L1.06 7.12 L2.92 6.89 L3.62 5.20 L2.47 3.71 L3.71 2.47 L5.20 3.62 L6.89 2.92 L7.12 1.06 L8.88 1.06 L9.11 2.92 L10.80 3.62 L12.29 2.47 L13.53 3.71 L12.38 5.20Z"/><circle cx="8" cy="8" r="2.2"/>`), // eight teeth around a hub
  arrowLeft: icon(`<path d="M13 8H3M7 4L3 8l4 4"/>`, 16),
  chevronDown: icon(`<path d="M4 6l4 4 4-4"/>`, 16),
  // the needle moves (shared/styles.css), the surface stays; the inner svg ends at the surface and hides what is stuck in
  pin: icon(`<svg x="-4" y="-8" width="24" height="20.5"><path class="pin" d="M9.5 10h5M10.5 10v3.5l-2 3h7l-2-3V10M12 16.5V23"/></svg><path d="M2.5 12.5h11"/>`),
  check: icon(`<path d="M3 8.5l3 3 7-7"/>`, 16),
  bin: icon(`<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 9h6l.5-9"/>`),
  cross: icon(`<path d="M4 4l8 8M12 4l-8 8"/>`, 16),
  sliders: icon(`<path d="M2 4h7.5M12.5 4H14M2 8h2.5M7.5 8H14M2 12h8.5M13.5 12H14"/><circle cx="11" cy="4" r="1.5"/><circle cx="6" cy="8" r="1.5"/><circle cx="12" cy="12" r="1.5"/>`, 16),
};
