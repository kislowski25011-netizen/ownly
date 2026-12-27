"use client";

/* Adapted from React Bits "Magnet", see LICENSE.md. */
import gsap from "gsap";
import { type ReactNode, useEffect, useRef } from "react";

const REACH = 70;
const STRENGTH = 0.22;

/** Leans what is inside a little towards a mouse that comes near. */
export function Magnet({ children, className }: { children: ReactNode; className?: string }) {
  const field = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference) and (hover: hover)", () => {
      const x = gsap.quickTo(inner.current, "x", { duration: 0.6, ease: "power3.out" });
      const y = gsap.quickTo(inner.current, "y", { duration: 0.6, ease: "power3.out" });
      const move = (event: PointerEvent) => {
        // The field itself does not move, so the button cannot run after its own position.
        const box = field.current!.getBoundingClientRect();
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height / 2);
        const near = Math.abs(dx) < box.width / 2 + REACH && Math.abs(dy) < box.height / 2 + REACH;
        x(near ? dx * STRENGTH : 0);
        y(near ? dy * STRENGTH : 0);
      };
      const watch = new IntersectionObserver(([entry]) => {
        if (entry!.isIntersecting) addEventListener("pointermove", move, { passive: true });
        else removeEventListener("pointermove", move);
      });
      watch.observe(field.current!);
      return () => {
        watch.disconnect();
        removeEventListener("pointermove", move);
      };
    });
    return () => media.revert();
  }, []);

  return (
    <div ref={field} className={className}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
