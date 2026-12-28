"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { rememberOpened, type Thing } from "./stage";

/**
 * Loads the whole order when the pointer, finger or focus arrives, so what stands in the list can travel straight into
 * the finished page. A quick tap may still show the skeleton first, which then holds the same picture.
 */
export function OrderLink({
  id,
  things,
  className,
  children,
}: {
  id: string;
  things?: Thing[];
  className?: string;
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
      onClick={() => things && rememberOpened(id, things)}
      className={className}
    >
      {children}
    </Link>
  );
}
