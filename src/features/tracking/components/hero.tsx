import type { ReactNode } from "react";
import { Scene, type SceneName } from "@/features/way/components/scene";
import { cn } from "@/lib/utils";
import styles from "./hero.module.css";

export type WayStop = { name: string; note?: string | null; reached: boolean };

/** One delivery over the whole window: a photo of where it is, one sentence, and its way as a line. */
export function Hero({
  scene,
  title,
  children,
  stops,
  label,
  noted,
}: {
  scene: SceneName;
  title: string;
  children: ReactNode;
  stops: WayStop[];
  label: string;
  /** The note about sample data stands above and takes some of the height. */
  noted: boolean;
}) {
  const at = stops.findLastIndex((s) => s.reached);
  return (
    <section
      data-road={scene === "lorry" || scene === "van" || undefined}
      className={cn(styles.hero, noted && styles.noted, "relative flex flex-col justify-between lg:rounded-xl")}
    >
      <Scene of={scene} className="max-lg:bottom-24 lg:rounded-xl" />
      <div className={cn(styles.words, "relative px-5 pt-8 sm:px-8 lg:px-12 lg:pt-12")}>
        <h1 className={styles.title}>{title}</h1>
        {children}
      </div>
      <div className={cn(styles.foot, "relative px-5 pt-14 sm:px-8 lg:rounded-b-xl lg:px-12 lg:pt-24 lg:pb-8")}>
        <ol aria-label={label} className={styles.way} style={{ "--stops": stops.length } as React.CSSProperties}>
          <li aria-hidden role="presentation" className={styles.line}>
            <span style={{ "--part": at / (stops.length - 1) } as React.CSSProperties} />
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
