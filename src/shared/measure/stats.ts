export const median = (a: ArrayLike<number>): number => {
  const n = a.length;
  if (!n) return NaN;
  const s = Float64Array.from(a).sort();
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
export const mean = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
/** Population standard deviation (an alternating 0.7/1.3 series gives CV 0.30, as test 7 expects). */
export const std = (a: number[]): number => {
  const m = mean(a);
  return a.length ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length) : NaN;
};
export const cv = (a: number[]): number => std(a) / mean(a);
export function median3(a: number[]): number[] {
  return a.map((y, i) => {
    if (i === 0 || i === a.length - 1) return y;
    const x = a[i - 1], z = a[i + 1];
    return Math.max(Math.min(x, y), Math.min(Math.max(x, y), z));
  });
}
export function linfit(xs: number[], ys: number[]) {
  const mx = mean(xs), my = mean(ys);
  let num = 0, den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  const slope = den ? num / den : 0;
  return { slope, at: (x: number) => my + slope * (x - mx) };
}
