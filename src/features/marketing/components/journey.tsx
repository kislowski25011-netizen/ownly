"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";
import { Scene, type SceneName } from "@/features/way/components/scene";
import { cn } from "@/lib/utils";
import styles from "./journey.module.css";
import { wrap } from "./parts";

gsap.registerPlugin(ScrollTrigger);

export type Stop = { scene: SceneName; word: string; text: string; facts: { label: string; value: string }[] };

/**
 * One purchase in four photos that fill the window. The page holds still while a parcel lands, a lorry drives through
 * and the door comes closer. Without scripts or with reduced motion the photos stand below each other.
 */
export function Journey({ stops, title, example }: { stops: Stop[]; title: string; example: string }) {
  const track = useRef<HTMLElement>(null);

  useEffect(() => {
    const media = gsap.matchMedia(track);
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const slides = gsap.utils.toArray<HTMLElement>("[data-slide]");
      const part = (slide: HTMLElement, name: string) => slide.querySelector(`[data-part="${name}"]`);
      // Each photo holds for one length, the change to the next one lies between them.
      const line = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: track.current, start: "top top", end: "bottom bottom", scrub: 0.4 },
      });
      slides.forEach((slide, i) => {
        const at = i * 1.3;
        const words = slide.querySelectorAll("[data-word]");
        if (i > 0) {
          line
            .fromTo(
              slide,
              { clipPath: "inset(100% 0 0 0)" },
              { clipPath: "inset(0% 0 0 0)", duration: 0.5, ease: "power2.inOut" },
              at - 0.5,
            ) // prettier-ignore
            .fromTo(
              words,
              { yPercent: 60, autoAlpha: 0 },
              { yPercent: 0, autoAlpha: 1, duration: 0.28, stagger: 0.05, ease: "power2.out" },
              at - 0.22,
            ) // prettier-ignore
            .to(
              slides[i - 1]!.querySelectorAll("[data-word]"),
              { yPercent: -50, autoAlpha: 0, duration: 0.26 },
              at - 0.5,
            );
        }
        const way = part(slide, "way");
        if (way) {
          // In from the left, slowly through the middle, and away.
          line
            .fromTo(way, { x: () => innerWidth * -1.1 }, { x: () => innerWidth * -0.06, duration: 0.6, ease: "power2.out" }, at - 0.4) // prettier-ignore
            .to(way, { x: () => innerWidth * 0.06, duration: 0.5 })
            .to(way, { x: () => innerWidth * 1.1, duration: 0.5, ease: "power2.in" });
          line.fromTo(part(slide, "verge"), { xPercent: 0 }, { xPercent: -66.6, duration: 1.8 }, at - 0.4);
        } else
          line.fromTo(part(slide, "set"), { scale: i ? 1.16 : 1 }, { scale: i ? 1 : 1.08, duration: 1.5 }, Math.max(0, at - 0.5)); // prettier-ignore
      });

      // The first parcel lands when the photo has come into view.
      const first = slides[0]!;
      gsap
        .timeline({ scrollTrigger: { trigger: track.current, start: "top 35%", toggleActions: "play none none reset" } })
        .fromTo(part(first, "parcel"), { y: () => -innerHeight, rotation: -5 }, { y: 0, rotation: 0, duration: 1.1, ease: "bounce.out" }, 0) // prettier-ignore
        .fromTo(part(first, "shadow"), { opacity: 0, scale: 1.3 }, { opacity: 1, scale: 1, duration: 0.42, ease: "power2.in" }, 0); // prettier-ignore
    });
    return () => media.revert();
  }, []);

  return (
    <section ref={track} aria-label={title} className={styles.track}>
      <div className={styles.pin}>
        {stops.map(({ scene, word, text, facts }) => (
          <article key={word} data-slide data-road={scene === "lorry" || undefined} className={styles.slide}>
            <Scene of={scene} by="scroll" />
            <div className={cn(wrap, styles.words)}>
              <h2 data-word className={styles.word}>
                {word}
              </h2>
              <p data-word className="mt-4 max-w-[26rem] text-lg text-pretty sm:mt-6 sm:text-xl">
                {text}
              </p>
            </div>
            <div className={styles.facts}>
              <div className={wrap}>
                <dl className="contents">
                  {facts.map(({ label, value }) => (
                    <div key={label} data-word>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.example}>{example}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
