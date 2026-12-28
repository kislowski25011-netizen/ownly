"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLenis } from "lenis/react";
import { useEffect, useRef, useState } from "react";
import { Route, shareOf } from "@/features/street/components/route";
import { Street, type StreetHandle } from "@/features/street/components/street";
import { STOPS } from "@/features/street/motion";
import { PLACES } from "@/features/street/places";
import { cn } from "@/lib/utils";
import styles from "./journey.module.css";
import { wrap } from "./parts";

gsap.registerPlugin(ScrollTrigger);

export type Stop = {
  at: keyof typeof STOPS;
  word: string;
  text: string;
  facts: { label: string; value: string }[];
};

/** The same condition as in journey.module.css. A phone needs more height, because words and facts stand above each other. */
const ENOUGH_ROOM =
  "(prefers-reduced-motion: no-preference) and ((min-height: 40.5rem) or ((min-height: 34rem) and (width >= 48rem)))";

/** Share of the way between two stations in which the van waits, so there is time to read. */
const REST = 0.4;

/** From the scroll position to a place on the street. */
function placeAt(way: number, stops: Stop[]) {
  const from = Math.min(Math.floor(way), stops.length - 2);
  const part = gsap.utils.clamp(0, 1, (way - from - REST / 2) / (1 - REST));
  return gsap.utils.interpolate(STOPS[stops[from]!.at], STOPS[stops[from + 1]!.at], part);
}

/**
 * One purchase from the warehouse to the repair, along our small street. The page holds still while a van drives from
 * station to station, and each one shows what is kept there. Without scripts or with reduced motion it is a list.
 */
export function Journey({
  stops,
  title,
  example,
  label,
  hint,
}: {
  stops: Stop[];
  title: string;
  example: string;
  label: string;
  hint: string;
}) {
  const track = useRef<HTMLElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const street = useRef<StreetHandle>(null);
  const trigger = useRef<ScrollTrigger>(null);
  const [now, setNow] = useState(0);
  const lenis = useLenis();
  const at = stops[now]!.at;

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add(ENOUGH_ROOM, () => {
      const follow = (progress: number) => {
        const way = progress * (stops.length - 1);
        street.current?.aim(placeAt(way, stops));
        setNow(Math.round(way));
      };
      const pinned = ScrollTrigger.create({
        trigger: track.current,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => follow(self.progress),
      });
      // The van drives in while the section comes into view.
      ScrollTrigger.create({
        trigger: track.current,
        start: "top 70%",
        end: "top top",
        onUpdate: ({ progress }) => {
          if (!pinned.progress) street.current?.aim(gsap.utils.interpolate(-5, STOPS[stops[0]!.at], progress));
        },
      });
      trigger.current = pinned;
      follow(pinned.progress);
      return () => (trigger.current = null);
    });
    return () => media.revert();
  }, [stops]);

  const drive = (x: number) => {
    const places = stops.map((stop) => ({ x: STOPS[stop.at] }));
    if (line.current) line.current.style.transform = `scaleX(${shareOf(x, places)})`;
  };
  const goTo = (index: number) => {
    const way = trigger.current;
    if (way) lenis?.scrollTo(way.start + ((way.end - way.start) * index) / (stops.length - 1), { duration: 1.6 });
  };

  return (
    <section ref={track} className={styles.track}>
      <div className={styles.pin}>
        <div className={cn(wrap, styles.head)}>
          <h2 className="text-[1.625rem] leading-[1.1] font-semibold tracking-[-0.03em] text-balance sm:text-[2.25rem]">
            {title}
          </h2>
          <p className="mt-2 text-sm text-muted sm:text-base">{example}</p>
        </div>

        <ol className={cn(wrap, styles.sheets)}>
          {stops.map(({ word, text, facts }, i) => (
            <li key={word} data-step={i === now ? "now" : i < now ? "before" : "after"} className={styles.sheet}>
              <div>
                <h3 className={styles.word}>{word}</h3>
                <p className="mt-2 max-w-[27rem] text-pretty text-muted sm:mt-3 sm:text-lg">{text}</p>
              </div>
              <dl className={styles.facts}>
                {facts.map(({ label: name, value }) => (
                  <div key={name}>
                    <dt className="text-muted">{name}</dt>
                    <dd className="text-right font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ol>

        <Street
          ref={street}
          chase
          toy
          stop={STOPS[at]}
          trip={at}
          parcel={at === "home" ? PLACES.doorstep : at === "shop" ? PLACES.counter : null}
          warn={at === "workshop"}
          onDrive={drive}
          className={styles.street}
        />

        <div className={cn(wrap, styles.tools)}>
          <Route
            stops={stops.map(({ at: place, word }, i) => ({ x: STOPS[place], name: word, reached: i <= now }))}
            at={now}
            line={line}
            label={label}
            onChoose={goTo}
          />
          <p className={cn(styles.hint, "text-sm text-muted")}>{hint}</p>
        </div>
      </div>
    </section>
  );
}
