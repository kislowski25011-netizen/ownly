import { cn } from "@/lib/utils";

/**
 * One series, one hue: money is drawn in ink, colour belongs to deadlines. Every bar carries its value as text on hover
 * and focus, and the whole chart is a list for screen readers. The amount of the chosen month stands above it.
 */
export function BarChart({
  bars,
  label,
}: {
  bars: { key: string; label: string; value: number; text: string; highlight?: boolean }[];
  label: string;
}) {
  const max = Math.max(1, ...bars.map((b) => b.value));
  return (
    <ul aria-label={label} className="flex h-44 items-stretch">
      {bars.map((bar) => (
        <li
          key={bar.key}
          tabIndex={0}
          aria-label={`${bar.label}: ${bar.text}`}
          className="group flex min-w-0 flex-1 flex-col items-center rounded-sm"
        >
          <span
            aria-hidden
            className="relative flex w-full flex-1 items-end justify-center border-b border-control/50 px-[3px] sm:px-1.5"
          >
            <span
              className={cn(
                "block w-full max-w-9 rounded-t-[5px] transition-colors",
                bar.highlight ? "bg-ink" : "bg-track group-hover:bg-control group-focus:bg-control",
              )}
              style={{ height: `${bar.value === 0 ? 0 : Math.max(2, (bar.value / max) * 82)}%` }}
            />
            <span
              className="absolute rounded-sm bg-canvas px-1 text-xs whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus:opacity-100"
              style={{ bottom: `calc(${(bar.value / max) * 82}% + 4px)` }}
            >
              {bar.text}
            </span>
          </span>
          <span aria-hidden className={cn("mt-2 text-xs", bar.highlight ? "font-medium" : "text-muted")}>
            {bar.label}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A budget as a thin line in ink. Only the part above the budget has a colour. With `today`, a mark shows how much of the
 * month has passed, so that "ahead" or "behind" can be seen without a sentence.
 */
export function Meter({
  ratio,
  label,
  text,
  today,
  className,
}: {
  ratio: number;
  label: string;
  /** "128 € of 300 €". Read out, because a percentage stops at 100. */
  text?: string;
  /** Share of the period that has passed, 0 to 1. */
  today?: number;
  className?: string;
}) {
  const over = ratio > 1;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(ratio * 100))}
      aria-valuetext={text}
      className={cn("relative h-1.5 rounded-full", over ? "bg-warning-mark" : "bg-track", className)}
    >
      <div
        className="h-full origin-left rounded-full bg-ink transition-transform duration-500 ease-out"
        style={{ transform: `scaleX(${over ? 1 / ratio : Math.max(0, ratio)})` }}
      />
      {today !== undefined && !over && (
        <span aria-hidden className="absolute -top-[3px] -ml-px h-3 w-0.5 bg-ink" style={{ left: `${today * 100}%` }} />
      )}
    </div>
  );
}
