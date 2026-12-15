// The Timing Coach mark: a bar line with a stroke landing just before it.
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4v16"/><circle cx="9.5" cy="12" r="2.5" fill="currentColor"/><path d="M3 20h18" stroke-width="1.5" opacity=".55"/></svg>`;

export const logoMark = (size: number) => MARK.replace("<svg ", `<svg width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false" `);
