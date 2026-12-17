/**
 * Picks a "nice" axis maximum and tick step (1, 2, 2.5 or 5 × 10^n) so that
 * about `targetTicks` gridlines cover `max`.
 */
export function niceScale(
  max: number,
  targetTicks = 4,
): { max: number; step: number; ticks: number[] } {
  if (max <= 0) return { max: 1, step: 1, ticks: [0, 1] };

  const rough = max / targetTicks;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const residual = rough / magnitude;
  const factor =
    residual <= 1
      ? 1
      : residual <= 2
        ? 2
        : residual <= 2.5
          ? 2.5
          : residual <= 5
            ? 5
            : 10;
  const step = factor * magnitude;
  const niceMax = Math.ceil(max / step) * step;

  const ticks: number[] = [];
  for (let value = 0; value <= niceMax + step / 2; value += step) {
    ticks.push(Math.round(value));
  }
  return { max: niceMax, step, ticks };
}
