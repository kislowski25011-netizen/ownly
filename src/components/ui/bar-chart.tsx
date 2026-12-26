import { cn } from "@/lib/utils";

/**
 * One series, one hue. Every bar carries its value as text (visible for the highlighted bar, on hover and focus for
 * the rest) and the whole chart is a list for screen readers.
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
                "block w-full max-w-9 rounded-t-[4px] transition-colors",
                bar.highlight ? "bg-accent" : "bg-track group-hover:bg-control group-focus:bg-control",
              )}
              style={{ height: `${bar.value === 0 ? 0 : Math.max(2, (bar.value / max) * 82)}%` }}
            />
            <span
              className={cn(
                "absolute text-xs whitespace-nowrap",
                bar.highlight ? "font-medium" : "opacity-0 group-hover:opacity-100 group-focus:opacity-100",
                "rounded-sm bg-surface px-1",
              )}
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

export function Meter({ ratio, label, className }: { ratio: number; label: string; className?: string }) {
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(ratio * 100))}
      className={cn("h-2 overflow-hidden rounded-full bg-track", className)}
    >
      <div
        className={cn(
          "h-full origin-left rounded-full transition-transform duration-500",
          ratio > 1 ? "bg-danger" : ratio >= 0.9 ? "bg-warning" : "bg-accent",
        )}
        style={{ transform: `scaleX(${Math.min(1, ratio)})` }}
      />
    </div>
  );
}
