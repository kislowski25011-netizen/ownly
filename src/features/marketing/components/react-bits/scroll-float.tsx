"use client";

/* Adapted from React Bits "ScrollFloat", see LICENSE.md. */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

/** A word whose letters rise stretched and settle one after the other while it comes in. */
export function ScrollFloat({ children }: { children: string }) {
  const word = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        word.current!.querySelectorAll("[data-letter]"),
        { opacity: 0, yPercent: 90, scaleY: 2.1, scaleX: 0.75, transformOrigin: "50% 0%" },
        {
          opacity: 1,
          yPercent: 0,
          scaleY: 1,
          scaleX: 1,
          ease: "back.inOut(1.8)",
          stagger: 0.04,
          scrollTrigger: { trigger: word.current, start: "top 98%", end: "top 55%", scrub: 0.3 },
        },
      );
    });
    return () => media.revert();
  }, []);

  return (
    <span ref={word} className="block">
      <span className="sr-only">{children}</span>
      <span aria-hidden>
        {children.split(" ").map((part, i) => (
          <span key={i}>
            <span className="inline-block whitespace-nowrap">
              {[...part].map((letter, j) => (
                <span key={j} data-letter className="inline-block">
                  {letter}
                </span>
              ))}
            </span>{" "}
          </span>
        ))}
      </span>
    </span>
  );
}
