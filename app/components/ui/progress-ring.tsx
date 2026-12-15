import { cn } from "~/lib/cn";

/**
 * The consent ring (docs/DESIGN.md §4 signature moment). Hand-built SVG: the
 * arc length is driven by `value` with a 240 ms ease-out transition, so live
 * consent replies visibly fill it. Exposed to assistive tech as a meter.
 */
export function ProgressRing({
  value,
  size = 132,
  stroke = 10,
  label,
  className,
}: {
  /** 0–1 */
  value: number;
  size?: number;
  stroke?: number;
  /** Accessible name, for example "Photo consent coverage". */
  label: string;
  className?: string;
}) {
  const clamped = Math.min(1, Math.max(0, value));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.round(clamped * 100);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("relative inline-grid place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--surface-2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--brand)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            transition: "stroke-dashoffset var(--dur-3) var(--ease-out)",
          }}
        />
      </svg>
      <span className="absolute text-2xl font-semibold tracking-tight text-ink tabular-nums">
        {pct}%
      </span>
    </div>
  );
}
