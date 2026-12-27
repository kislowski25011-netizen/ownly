"use client";

/* eslint-disable @next/next/no-img-element -- The pictures are small already, and a private photo must not pass an image service. */

import { useEffect, useRef, useState, ViewTransition, type CSSProperties, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { MODEL_LABELS, type ProductKind } from "../kind";

export type Thing = { kind: ProductKind; photo: string | null };
export type Shown = { things: Thing[]; title: string };

/** Changes with the pictures, because browsers keep them for a year. */
const FOLDER = "/objects/1";

/** The order someone just opened. Its object is on its way to the next page, so it must not turn in again there. */
let opened: { id: string; shown: Shown } | null = null;
export const rememberOpened = (id: string, shown: Shown) => {
  opened = { id, shown };
};
export const openedOrder = (id: string) => (opened?.id === id ? opened.shown : null);

/** Lets the object from a list travel to the order page and back. One per order and page. */
export const ObjectMorph = ({
  orderId,
  size,
  children,
}: {
  orderId: string;
  size: "small" | "large";
  children: ReactNode;
}) => (
  <ViewTransition name={`object-${orderId}`} share={`object-to-${size}`} default="none">
    {children}
  </ViewTransition>
);

/** Width and middle of each model in percent of the stage. The first product stands in front. */
const PLACES = {
  1: [[92, 50, 50]],
  2: [
    [78, 34, 53],
    [66, 71, 44],
  ],
  3: [
    [72, 27, 55],
    [64, 73, 53],
    [54, 50, 37],
  ],
} as const;

/** The cable of the plug reaches higher than anything else. */
const SMALLER: Partial<Record<ProductKind, number>> = { electronics: 0.8 };

/**
 * Where a purchase stands: the person's own photo, or white models of what they bought. The models turn into place when
 * they come into view. Without scripts, with reduced motion or on a slow line they simply stand there.
 */
export function Stage({
  things,
  title,
  orderId,
  large,
  turn = true,
  delay = 0,
  className,
}: Shown & {
  orderId?: string;
  large?: boolean;
  turn?: boolean;
  /** Milliseconds, so neighbours do not turn at the same moment. */
  delay?: number;
  className?: string;
}) {
  const t = useT();
  const box = useRef<HTMLSpanElement>(null);
  const photo = things.find((x) => x.photo)?.photo;
  const [state, setState] = useState<"wait" | "play" | "done">(() =>
    turn && !photo && !(orderId && opened?.id === orderId) ? "wait" : "done",
  );
  useEffect(() => {
    if (state !== "wait" || !box.current) return;
    let left = false;
    // From here on the script shows the model, however late someone scrolls to it.
    box.current.dataset.ready = "";
    const strips = [...box.current.querySelectorAll<HTMLImageElement>("[data-strip]")];
    const seen = new IntersectionObserver(
      async ([entry]) => {
        if (!entry?.isIntersecting) return;
        seen.disconnect();
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setState("done");
        for (const strip of strips) strip.src = strip.dataset.strip!;
        const ready = await Promise.race([
          Promise.all(strips.map((s) => s.decode())).then(() => true, () => false), // prettier-ignore
          new Promise<boolean>((end) => setTimeout(end, 900, false)),
        ]);
        if (!left) setState(ready ? "play" : "done");
      },
      { threshold: 0.2 },
    );
    seen.observe(box.current);
    return () => {
      left = true;
      seen.disconnect();
    };
  }, [state]);

  const models = things.slice(0, 3);
  const places = PLACES[(models.length || 1) as 1 | 2 | 3];
  return (
    <span
      ref={box}
      className={cn(
        "stage relative block aspect-4/3 overflow-clip bg-sunken",
        large ? "rounded-xl lg:aspect-square" : "rounded-lg",
        className,
      )}
    >
      {photo ? (
        <img
          src={photo}
          alt={t("Your photo of {product}", { product: title })}
          className="absolute inset-0 size-full object-cover"
          loading={large ? undefined : "lazy"}
        />
      ) : (
        <span role="img" aria-label={t(MODEL_LABELS[models[0]?.kind ?? "other"])} className="absolute inset-0 block">
          {models
            .map(({ kind }, i) => {
              const [width, x, y] = places[i]!;
              return (
                <span
                  key={i}
                  data-state={state}
                  className="turn"
                  style={
                    {
                      width: `${width * (SMALLER[kind] ?? 1)}%`,
                      left: `${x}%`,
                      top: `${y}%`,
                      "--wait": `${delay + i * 90}ms`,
                    } as CSSProperties
                  }
                >
                  <img
                    src={`${FOLDER}/${kind}-small.webp`}
                    srcSet={`${FOLDER}/${kind}-small.webp 480w, ${FOLDER}/${kind}.webp 1000w`}
                    sizes={large ? "(width < 64rem) 100vw, 34rem" : "18rem"}
                    alt=""
                    className="still"
                    loading={large ? undefined : "lazy"}
                  />
                  {/* The address comes with the first look at it, so nothing is loaded for a list nobody scrolls. */}
                  {state !== "done" && (
                    <img
                      data-strip={`${FOLDER}/${kind}-turn.webp`}
                      alt=""
                      className="strip"
                      // The last model starts last, so all have arrived with it.
                      onAnimationEnd={i === models.length - 1 ? () => setState("done") : undefined}
                    />
                  )}
                </span>
              );
            })
            .reverse()}
        </span>
      )}
    </span>
  );
}
