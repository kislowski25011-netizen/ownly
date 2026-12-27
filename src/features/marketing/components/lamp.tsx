"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

/** A light that follows the pointer over the dark picture around it. Touch screens get a slow sweep while scrolling. */
export function Lamp({ className }: { className: string }) {
  const light = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = light.current!;
    const area = node.parentElement!;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const x = gsap.quickTo(node, "x", { duration: 0.7, ease: "power3" });
      const y = gsap.quickTo(node, "y", { duration: 0.7, ease: "power3" });
      const quiet = new AbortController();
      const on = { signal: quiet.signal };
      area.addEventListener(
        "pointermove",
        (event) => {
          if (event.pointerType !== "mouse") return;
          const box = area.getBoundingClientRect();
          x(event.clientX - box.left);
          y(event.clientY - box.top);
          gsap.to(node, { opacity: 1, duration: 0.5, overwrite: "auto" });
        },
        on,
      );
      area.addEventListener("pointerleave", () => gsap.to(node, { opacity: 0, duration: 0.8 }), on);
      return () => quiet.abort();
    });
    media.add("(prefers-reduced-motion: no-preference) and (hover: none)", () => {
      gsap.fromTo(
        node,
        { x: () => area.clientWidth * 1.1, y: () => area.clientHeight * 0.45, opacity: 0.9 },
        {
          x: () => area.clientWidth * 0.35,
          y: () => area.clientHeight * 0.75,
          ease: "none",
          scrollTrigger: {
            trigger: area,
            start: "top bottom",
            end: "bottom bottom",
            scrub: 0.5,
            invalidateOnRefresh: true,
          },
        },
      );
    });
    return () => media.revert();
  }, []);

  return <span ref={light} aria-hidden className={className} />;
}
