// The Vibrato Coach mark: a vibrato wave above its target line.
const MARK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11c1.5-6 3-6 4.5 0s3 6 4.5 0 3-6 4.5 0 3 6 4.5 0"/><path d="M3 19h18" stroke-width="1.5" opacity=".55"/></svg>`;

export const logoMark = (size: number) => MARK.replace("<svg ", `<svg width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false" `);
