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

/**
 * An axis from about `min` to about `max` for readings such as pH, where zero means nothing:
 * the steps are round, and the ticks may have decimals.
 */
export function rangeScale(
  min: number,
  max: number,
  targetTicks = 4,
): { min: number; max: number; ticks: number[] } {
  const span = max - min || Math.abs(max) * 0.1 || 1;
  const { step } = niceScale(span, targetTicks);
  const first = Math.floor(min / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(max / step - 1e-9));
  const tick = (i: number) => Number((i * step).toPrecision(12));
  return {
    min: tick(first),
    max: tick(last),
    ticks: Array.from({ length: last - first + 1 }, (_, i) => tick(first + i)),
  };
}

/** Like niceScale, for values that can be negative; 0 is always on the axis. */
export function signedScale(
  min: number,
  max: number,
  targetTicks = 4,
): { min: number; max: number; ticks: number[] } {
  const high = Math.max(0, max);
  const low = Math.max(0, -min);
  if (high + low === 0) return { min: 0, max: 1, ticks: [0] };
  const { step } = niceScale(high + low, targetTicks);
  // A small dip on the other side of zero does not get a whole step.
  const steps = (value: number) =>
    value < step / 2 ? 0 : Math.ceil(value / step);
  const above = steps(high);
  const below = steps(low);
  const ticks: number[] = [];
  for (let i = -below; i <= above; i++) ticks.push(i * step);
  return {
    min: below ? -below * step : 0 - low,
    max: above ? above * step : high,
    ticks,
  };
}
