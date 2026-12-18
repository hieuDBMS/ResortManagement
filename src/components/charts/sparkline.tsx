/**
 * A small trend line under a key figure. Decoration only: the figure and the
 * charts below carry the numbers, so it is hidden from screen readers.
 */
export function Sparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  if (values.length < 2 || values.every((v) => v === 0)) return null;
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const x = (i: number) => (i / (values.length - 1)) * 100;
  const y = (v: number) => 30 - ((v - min) / (max - min)) * 28;
  const line = values
    .map(
      (v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`,
    )
    .join("");
  return (
    <svg
      aria-hidden
      viewBox="0 0 100 32"
      preserveAspectRatio="none"
      className="h-10 w-full"
    >
      <path
        d={`${line}L100 ${y(0)}L0 ${y(0)}Z`}
        style={{ fill: color, opacity: 0.1 }}
      />
      <path
        d={line}
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        style={{ stroke: color }}
      />
    </svg>
  );
}
