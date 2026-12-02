import mono from "../logo/notelearner-mark-mono.svg?raw";

const svg = mono.trim();

/** The NoteLearner mark (logo/notelearner-mark-mono.svg); the stylesheet paints it pearl (--pearl). */
export function logoMark(size: number): string {
  return svg.replace('width="512" height="512"', `width="${size}" height="${size}" class="logo-mark" aria-hidden="true" focusable="false"`);
}
