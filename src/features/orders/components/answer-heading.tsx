"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The answer changes after most buttons below it, and the button that was pressed is gone then. Without this the
 * keyboard and a screen reader would start again at the top of the page instead of at the new answer.
 */
export function AnswerHeading({
  situation,
  className,
  level: Heading = "h2",
  children,
}: {
  situation: string;
  level?: "h1" | "h2";
  className: string;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(situation);
  useEffect(() => {
    if (shown.current === situation) return;
    shown.current = situation;
    // After a closing dialog has tried to give the focus back to its button.
    const timer = setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) heading.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [situation]);
  return (
    <Heading ref={heading} tabIndex={-1} className={className}>
      {children}
    </Heading>
  );
}
