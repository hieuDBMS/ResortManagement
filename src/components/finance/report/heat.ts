/** Per cent of the colour in a step, on the card's own ground. */
const TINT = [0, 13, 27, 44, 64];

/**
 * The ground of a cell that is coloured by its amount, −4 to 4 (`heatOf`): blue for what
 * came in, orange for what went out, the card itself for neither.
 */
export function tint(heat: number): string | undefined {
  if (heat === 0) return undefined;
  const color = heat > 0 ? "var(--chart-1)" : "var(--chart-2)";
  return `color-mix(in oklab, ${color} ${TINT[Math.abs(heat)]}%, var(--card))`;
}
