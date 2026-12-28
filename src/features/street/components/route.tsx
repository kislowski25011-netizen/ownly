import type { Ref } from "react";
import { cn } from "@/lib/utils";
import styles from "./route.module.css";

export type RouteStop = { x: number; name: string; note?: string | null; reached: boolean };

/** How far along the line the van is. The stations stand evenly on it, whatever lies between them on the street. */
export function shareOf(x: number, stops: { x: number }[]) {
  const last = stops.length - 1;
  const next = stops.findIndex((stop) => x < stop.x);
  if (next === 0) return 0;
  if (next < 0) return 1;
  const [from, to] = [stops[next - 1]!.x, stops[next]!.x];
  return (next - 1 + (x - from) / (to - from)) / last;
}

/** The whole way on one line below the street. The van moves the dark part through `line`. */
export function Route({
  stops,
  at,
  line,
  label,
  onChoose,
}: {
  stops: RouteStop[];
  /** Index of the station that counts right now. */
  at: number;
  line: Ref<HTMLSpanElement>;
  label: string;
  onChoose?: (index: number) => void;
}) {
  const Text = onChoose ? "button" : "div";
  return (
    <div
      role={onChoose ? "navigation" : undefined}
      aria-label={onChoose && label}
      className={cn(styles.route, onChoose && styles.choice)}
      style={{ "--inset": `${50 / stops.length}%` } as React.CSSProperties}
    >
      <span aria-hidden className={styles.rest} />
      <span
        aria-hidden
        ref={line}
        className={styles.driven}
        style={{ transform: `scaleX(${at / (stops.length - 1)})` }}
      />
      <ol aria-label={onChoose ? undefined : label} className={styles.stops}>
        {stops.map(({ name, note, reached }, i) => (
          <li key={name} data-reached={reached || undefined} data-now={i === at || undefined}>
            <Text
              {...(onChoose && {
                type: "button" as const,
                "aria-current": i === at ? ("step" as const) : undefined,
                onClick: () => onChoose(i),
              })}
              className={styles.stop}
            >
              <span className={styles.name}>{name}</span>
              {note && <span className={styles.note}>{note}</span>}
            </Text>
          </li>
        ))}
      </ol>
    </div>
  );
}
