import { ViewTransition, type CSSProperties, type ReactNode } from "react";
import { Text } from "@/i18n/client";
import type { Stage } from "@/features/orders/lifeline";
import { cn } from "@/lib/utils";
import { TONE_TEXT } from "./feedback";
import { Dashes, Line, MARK } from "./line";

/** Lets the small line in a list grow into the large one on the order page, and back. One per order and page. */
export const LifelineMorph = ({
  orderId,
  size,
  children,
}: {
  orderId: string;
  size: "small" | "large";
  children: ReactNode;
}) => (
  <ViewTransition name={`lifeline-${orderId}`} share={`lifeline-to-${size}`} default="none">
    {children}
  </ViewTransition>
);

/** The line of one stage. Only the stage we are in is drawn to scale, and only between two known days. */
function StageLine({ stage, vertical }: { stage: Stage; vertical?: boolean }) {
  const { state, line, tone } = stage;
  if (state !== "now")
    return (
      <span
        className={cn(
          "absolute block rounded-full",
          state === "done" ? MARK[tone] : "bg-track",
          vertical ? "inset-y-0 left-1.5 w-1" : "inset-x-0 top-2 h-1",
        )}
      />
    );
  if (line)
    return (
      <span className={cn("absolute block", vertical ? "inset-y-0 left-0 w-4" : "inset-x-0 top-0 h-5")}>
        <Line drawing={line} tone={tone} estimated={Boolean(stage.estimated)} vertical={vertical} />
      </span>
    );
  // On its way or waiting, but nobody knows for how long.
  return (
    <span className={cn("absolute flex", vertical ? "inset-y-0 left-1.5 w-1 flex-col" : "inset-x-0 top-2 h-1")}>
      {tone !== "neutral" && <span className={cn("shrink-0", MARK[tone], vertical ? "h-6 w-1" : "h-1 w-6")} />}
      <Dashes vertical={vertical} className="flex-1" />
    </span>
  );
}

const COLUMN = {
  done: "fit-content(8.5rem)",
  now: "minmax(0,1fr)",
  next: "fit-content(9.5rem)",
} as const;

/**
 * The signature of OWNLY AI: one purchase from order to warranty. Past and future are narrow, the present is wide,
 * because that is where someone can still do something. On phones the line runs from top to bottom.
 */
export function Lifeline({ stages, label, className }: { stages: Stage[]; label: string; className?: string }) {
  const busy = stages.some((s) => s.state === "now");
  return (
    <ol
      aria-label={label}
      // A custom property, because the columns only exist from the sm breakpoint up. React's types do not know those.
      style={{ "--stages": stages.map((s) => (busy ? COLUMN[s.state] : "minmax(0,1fr)")).join(" ") } as CSSProperties}
      className={cn("grid sm:grid-cols-(--stages) sm:gap-x-1.5", className)}
    >
      {stages.map((stage) => {
        const now = stage.state === "now";
        const dated = Boolean(stage.line);
        return (
          <li
            key={stage.key}
            className={cn(
              now && "z-10",
              "relative pl-8 sm:pt-8 sm:pr-4 sm:pl-0",
              dated ? "min-h-32" : "min-h-9",
              "sm:min-h-0",
            )}
          >
            <span aria-hidden className="sm:hidden">
              <StageLine stage={stage} vertical />
            </span>
            <span aria-hidden className="max-sm:hidden">
              <StageLine stage={stage} />
            </span>
            <span className="flex flex-wrap items-baseline justify-between gap-x-3 max-sm:pb-3 sm:block">
              <span
                className={cn("block", now ? "font-semibold" : "font-medium", stage.state === "next" && "text-muted")}
              >
                {stage.label}
              </span>
              <span className={cn("block text-sm", TONE_TEXT[stage.state === "next" ? "neutral" : stage.tone])}>
                {stage.detail}
                {stage.estimated && (
                  <span className="text-muted">
                    {" "}
                    <Text of="(estimated)" />
                  </span>
                )}
              </span>
            </span>
            {stage.left && (
              <span
                className={cn(
                  "text-sm font-medium max-sm:absolute max-sm:bottom-3 max-sm:left-8 sm:absolute sm:top-8 sm:right-4",
                  TONE_TEXT[stage.tone],
                )}
              >
                {stage.left}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
