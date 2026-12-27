import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Translate } from "@/i18n/translate";
import { cn } from "@/lib/utils";
import { Lamp } from "./lamp";
import { wrap } from "./parts";
import { Magnet } from "./react-bits/magnet";
import { ScrollFloat } from "./react-bits/scroll-float";
import styles from "./story.module.css";

/** The picture opens up to the full width while it comes in. */
export function DoorstepPhoto({ t, children }: { t: Translate; children: ReactNode }) {
  return (
    <figure
      data-scene="photo"
      className={cn(styles.photo, "relative mx-2 h-[min(80svh,125vw)] sm:mx-4 lg:h-[min(88svh,52vw)]")}
    >
      <picture>
        <source media="(max-width: 63.99rem)" srcSet="/film/3/label-tall.webp" />
        <img
          src="/film/3/label.webp"
          alt={t("The closed parcel from close up, with its label")}
          loading="lazy"
          className="object-right"
        />
      </picture>
      <figcaption className="absolute top-8 left-6 max-w-[8.5em] text-[clamp(2.25rem,5.2vw,5.75rem)] leading-[1] font-semibold tracking-[-0.045em] text-daylight-ink sm:top-[14%] sm:left-[5%]">
        {children}
      </figcaption>
    </figure>
  );
}

/** What happens after the parcel went back, on a dark ground of its own. */
export function Waiting({ title, children, letter }: { title: string; children: ReactNode; letter: ReactNode }) {
  return (
    <section className={cn(styles.chapter, "py-20 sm:py-32")}>
      <div className={cn(wrap, "grid items-center gap-10 lg:grid-cols-2 lg:gap-20")}>
        <div>
          <h2 className="text-[clamp(2.25rem,4.6vw,4.25rem)] leading-[1.02] font-semibold tracking-[-0.04em] text-balance">
            <ScrollFloat>{title}</ScrollFloat>
          </h2>
          {children}
        </div>
        {letter}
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
    <section data-scene="evening" className={cn(styles.evening, "mx-2 rounded-xl sm:mx-4")}>
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="/film/3/evening-tall.webp" />
        <img src="/film/3/evening.webp" alt="" loading="lazy" />
      </picture>
      <Lamp className={styles.lamp!} />
      <div
        className={cn(
          wrap,
          "relative flex min-h-[min(92svh,60rem)] flex-col justify-between gap-16 py-12 max-lg:min-h-[52rem] sm:py-20",
        )}
      >
        <div>
          <h2 className="max-w-[7.5em] text-[clamp(2.75rem,5.8vw,6.25rem)] leading-[0.98] font-semibold tracking-[-0.045em]">
            {title}
          </h2>
          <p className="mt-5 text-xl">{lead}</p>
          <Magnet className="mt-8 w-fit">
            <Link
              href="/signup"
              className="group mt-8 inline-flex h-14 items-center gap-3 rounded-[14px] bg-night-ink px-7 text-lg font-medium text-daylight-ink shadow-float transition-transform duration-150 active:scale-[0.975]"
            >
              {action}
              <ArrowRight
                aria-hidden
                className="size-5 transition-transform duration-300 ease-out group-hover:translate-x-1"
              />
            </Link>
          </Magnet>
        </div>
        <div className="w-full max-w-[28rem] rounded-xl bg-surface p-5 text-ink shadow-float sm:p-7">{children}</div>
      </div>
    </section>
  );
}
