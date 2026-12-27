"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

/**
 * Loads the whole order when the pointer, finger or focus arrives, so the line in the row can grow straight into the
 * finished page. A quick tap may still show the skeleton first.
 */
export function OrderLink({
  id,
  className,
  label,
  children,
}: {
  id: string;
  className?: string;
  /** Read out instead of the content, where the content is mostly a drawing. */
  label?: string;
  children: ReactNode;
}) {
  const [near, setNear] = useState(false);
  const load = () => setNear(true);
  return (
    <Link
      href={`/orders/${id}`}
      prefetch={near ? true : null}
      onPointerEnter={load}
      onTouchStart={load}
      onFocus={load}
      className={className}
      aria-label={label}
    >
      {children}
    </Link>
  );
}
