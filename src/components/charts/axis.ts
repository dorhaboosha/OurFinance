/** Round amounts for a chart's axis, from 0 to the largest sum or just over it (in agorot). */
export function axisTicks(max: number): number[] {
  // A fifth of it, rounded up to 1, 2 or 5 and zeros; at least 1 ₪.
  const rough = Math.max(max / 5, 100);
  const zeros = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((digit) => digit * zeros).find((value) => value >= rough)!;
  const count = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}
