"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * A link or button inside the page is gone once the next page is there, and the keyboard would start again at the very
 * top. It goes on at the start of the content instead. Focus that is still somewhere is left alone.
 */
export function KeepFocus() {
  const pathname = usePathname();
  const last = useRef(pathname);
  useEffect(() => {
    if (last.current === pathname) return;
    last.current = pathname;
    // After a closing dialog or menu has tried to give the focus back to its button.
    const timer = setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body)
        document.getElementById("main")?.focus({ preventScroll: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [pathname]);
  return null;
}
