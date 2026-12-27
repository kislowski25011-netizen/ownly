import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Translate } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import { wrap } from "./parts";
import styles from "./story.module.css";

/** A sentence whose words light up as they pass the middle of the screen. */
export function LitWords({ children, className }: { children: string; className?: string }) {
  const words = children.split(" ");
  return (
    <p className={cn(styles.words, className)}>
      {words.map((word, i) => (
        <span key={i} style={{ "--i": i / words.length } as CSSProperties}>
          {word}{" "}
        </span>
      ))}
    </p>
  );
}

/** The picture opens up to the full width while it comes in. */
export function DoorstepPhoto({ t, children }: { t: Translate; children: ReactNode }) {
  return (
    <figure className={cn(styles.photo, "relative mx-2 h-[min(80svh,125vw)] sm:mx-4 lg:h-[min(88svh,52vw)]")}>
      <picture>
        <source media="(max-width: 63.99rem)" srcSet="/film/1/label-tall.webp" />
        <img
          src="/film/1/label.webp"
          alt={t("The closed parcel from close up, with its label")}
          loading="lazy"
          className="object-right"
        />
      </picture>
      <figcaption className="text-daylight-ink absolute top-8 left-6 max-w-[8.5em] text-[clamp(2.25rem,5.2vw,5.75rem)] leading-[1] font-semibold tracking-[-0.045em] sm:top-[14%] sm:left-[5%]">
        {children}
      </figcaption>
    </figure>
  );
}

export type Row = { word: string; text: string; value: string; note: string };

/** Four things one buys along with everything, in letters as large as they matter afterwards. */
export function BigRows({ rows, title, children }: { rows: Row[]; title: string; children: ReactNode }) {
  return (
    <section className={cn(styles.chapter, "mt-24 pt-20 pb-16 sm:mt-36 sm:pt-32 sm:pb-28")}>
      <div className={wrap}>
        <h2 className="max-w-[12em] text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-[2.75rem]">
          {title}
        </h2>
        <dl className="mt-12 sm:mt-20">
          {rows.map(({ word, text, value, note }) => (
            <div
              key={word}
              className={cn(
                styles.row,
                "relative grid gap-x-10 gap-y-3 py-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,19rem)] lg:items-end",
              )}
            >
              <dt
                className={cn(
                  styles.big,
                  "text-[clamp(2.75rem,11.4vw,8.5rem)] leading-[1.02] font-semibold tracking-[-0.05em] break-words",
                )}
              >
                {word}
              </dt>
              <dd className="lg:pb-3">
                <span className="text-night-green block text-xl font-semibold">{value}</span>
                <span className="text-night-muted block text-sm">{note}</span>
                <span className="text-night-text mt-3 block text-lg">{text}</span>
                <span aria-hidden className={cn(styles.rule, "bg-night-line absolute inset-x-0 bottom-0 h-px")} />
              </dd>
            </div>
          ))}
        </dl>
        {children}
      </div>
    </section>
  );
}

/** The same door in the evening, and the doorstep is empty. */
export function Evening({
  title,
  lead,
  action,
  children,
}: {
  title: string;
  lead: string;
  action: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(styles.evening, "mx-2 rounded-xl sm:mx-4")}>
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="/film/1/evening-tall.webp" />
        <img src="/film/1/evening.webp" alt="" loading="lazy" />
      </picture>
      <div
        className={cn(
          wrap,
          "relative flex min-h-[min(92svh,60rem)] flex-col justify-between gap-16 py-12 max-lg:min-h-[52rem] sm:py-20",
        )}
      >
        <div>
          <h2 className="max-w-[7.5em] text-[clamp(2.75rem,7vw,7rem)] leading-[0.98] font-semibold tracking-[-0.045em]">
            {title}
          </h2>
          <p className="mt-5 text-xl">{lead}</p>
          <Link
            href="/signup"
            className="group bg-night-ink text-daylight-ink mt-8 inline-flex h-14 items-center gap-3 rounded-[14px] px-7 text-lg font-medium shadow-float transition-transform duration-150 active:scale-[0.975]"
          >
            {action}
            <ArrowRight
              aria-hidden
              className="size-5 transition-transform duration-300 ease-out group-hover:translate-x-1"
            />
          </Link>
        </div>
        <div className="w-full max-w-[28rem] rounded-xl bg-surface p-5 text-ink shadow-float sm:p-7">{children}</div>
      </div>
    </section>
  );
}
