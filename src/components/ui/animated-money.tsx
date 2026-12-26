"use client";

import { useLayoutEffect, useRef } from "react";
import { formatMoney } from "@/lib/money";

/** Counts from the previous value to the new one when it changes, for example when switching months. The first render is the real value. */
export function AnimatedMoney({ minor, currency, locale }: { minor: number; currency: string; locale: string }) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(minor);
  useLayoutEffect(() => {
    const from = shown.current;
    if (from === minor || !node.current) return;
    const write = (value: number) => {
      shown.current = value;
      if (node.current) node.current.textContent = formatMoney(value, currency, locale);
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      write(minor);
      return;
    }
    write(from);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / 420);
      write(t === 1 ? minor : Math.round(from + (minor - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [minor, currency, locale]);
  return (
    <>
      <span ref={node} aria-hidden>
        {formatMoney(minor, currency, locale)}
      </span>
      <span className="sr-only">{formatMoney(minor, currency, locale)}</span>
    </>
  );
}
