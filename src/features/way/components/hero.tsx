import type { ReactNode } from "react";
import { AnswerHeading } from "@/features/orders/components/answer-heading";
import { cn } from "@/lib/utils";
import styles from "./hero.module.css";

export type WayStop = { name: string; note?: string | null; reached: boolean };

/**
 * One thing over the whole window: a photo, one sentence, and its way as a line. A road runs into the dark at its
 * lower edge, and the hourglass stands on the right, so the words keep to the left.
 */
export function Hero({
  picture,
  kind = "photo",
  situation,
  title,
  children,
  stops,
  part,
  label,
  noted,
}: {
  picture: ReactNode;
  kind?: "photo" | "road" | "glass";
  /** Changes with the state, so the keyboard lands on the new sentence. */
  situation: string;
  title: string;
  children: ReactNode;
  stops: WayStop[];
  /** How much of the line is drawn, 0 to 1. Without it the line ends at the last station that was reached. */
  part?: number;
  label: string;
  /** The note about sample data stands above and takes some of the height. */
  noted: boolean;
}) {
  const at = stops.findLastIndex((s) => s.reached);
  return (
    <section
      data-kind={kind}
      className={cn(styles.hero, noted && styles.noted, "relative flex flex-col justify-between lg:rounded-xl")}
    >
      {picture}
      <div className={cn(styles.words, "relative px-5 pt-8 sm:px-8 lg:px-12 lg:pt-12")}>
        <AnswerHeading level="h1" situation={situation} className={styles.title!}>
          {title}
        </AnswerHeading>
        {children}
      </div>
      <div className={cn(styles.foot, "relative px-5 pt-14 sm:px-8 lg:rounded-b-xl lg:px-12 lg:pt-24 lg:pb-8")}>
        <ol aria-label={label} className={styles.way} style={{ "--stops": stops.length } as React.CSSProperties}>
          <li aria-hidden role="presentation" className={styles.line}>
            <span style={{ "--part": part ?? Math.max(0, at) / (stops.length - 1) } as React.CSSProperties} />
          </li>
          {stops.map(({ name, note, reached }, i) => (
            <li key={name} data-reached={reached || undefined} aria-current={i === at ? "step" : undefined}>
              <span className="block font-medium">{name}</span>
              {note && <span className="block text-sm max-sm:text-xs">{note}</span>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
