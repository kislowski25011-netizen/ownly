"use client";

import { useEffect, useState, type ReactNode } from "react";

let seen = false;

/** Lines draw themselves the first time. Someone who comes back from an order finds them where they were. */
export function DrawOnce({ children, className }: { children: ReactNode; className?: string }) {
  const [drawn] = useState(() => typeof window !== "undefined" && seen);
  useEffect(() => {
    seen = true;
  }, []);
  return (
    <div data-drawn={drawn || undefined} className={className}>
      {children}
    </div>
  );
}
