"use client";

/* Adapted from React Bits "ScrollReveal", see LICENSE.md. */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

/** A sentence whose words come into focus one after the other while it passes. */
export function ScrollReveal({ children, className }: { children: string; className?: string }) {
  const sentence = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const words = sentence.current!.querySelectorAll("[data-word]");
      gsap.fromTo(
        words,
        // Paler, but still well over 3:1 on the page, which is enough for letters of this size.
        { opacity: 0.55, filter: "blur(3px)" },
        {
          opacity: 1,
          filter: "blur(0px)",
          ease: "none",
          stagger: 0.12,
          scrollTrigger: { trigger: sentence.current, start: "top 78%", end: "bottom 48%", scrub: 0.3 },
        },
      );
    });
    return () => media.revert();
  }, []);

  return (
    <p ref={sentence} className={className}>
      <span className="sr-only">{children}</span>
      <span aria-hidden>
        {children.split(" ").map((word, i) => (
          <span key={i}>
            <span data-word className="inline-block">
              {word}
            </span>{" "}
          </span>
        ))}
      </span>
    </p>
  );
}
