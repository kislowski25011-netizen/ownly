import { ViewTransition, type ReactNode } from "react";
import { Text } from "@/i18n/client";
import type { Stage, Tone } from "@/features/orders/lifeline";
import { cn } from "@/lib/utils";

const FILL: Record<Tone, string> = {
  neutral: "bg-ink",
  accent: "bg-accent",
  transit: "bg-transit",
  warning: "bg-warning",
  danger: "bg-danger",
};
const TEXT: Record<Tone, string> = {
  neutral: "text-muted",
  accent: "text-accent",
  transit: "text-transit",
  warning: "text-warning",
  danger: "text-danger",
};

const Bar = ({ stage, className }: { stage: Stage; className?: string }) => (
  <span className={cn("block overflow-hidden rounded-full bg-track", className)}>
    <span
      className={cn(
        "block h-full origin-left rounded-full transition-transform duration-500 ease-out",
        FILL[stage.tone],
      )}
      style={{ transform: `scaleX(${stage.progress})` }}
    />
  </span>
);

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

/** The signature of OWNLY AI: one purchase, drawn from order to warranty. */
export function Lifeline({ stages, label, className }: { stages: Stage[]; label: string; className?: string }) {
  return (
    <ol aria-label={label} className={cn("grid gap-0 sm:auto-cols-fr sm:grid-flow-col sm:gap-1.5", className)}>
      {stages.map((stage) => (
        <li key={stage.key} className="grid grid-cols-[6px_minmax(0,1fr)] gap-x-4 sm:block">
          <Bar stage={stage} className="hidden h-2 sm:block" />
          {/* On phones the line runs top to bottom next to the labels. */}
          <span aria-hidden className="mb-1 block overflow-hidden rounded-full bg-track sm:hidden">
            <span
              className={cn("block h-full origin-top rounded-full", FILL[stage.tone])}
              style={{ transform: `scaleY(${stage.progress})` }}
            />
          </span>
          <span className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 pb-3 sm:block sm:min-h-0 sm:pt-3 sm:pr-3 sm:pb-0">
            <span className="block font-medium">{stage.label}</span>
            <span className={cn("block text-sm", TEXT[stage.tone])}>
              {stage.detail}
              {stage.estimated && (
                <span className="text-muted">
                  {" "}
                  <Text of="(est.)" />
                </span>
              )}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function MiniLifeline({ stages, className }: { stages: Stage[]; className?: string }) {
  return (
    <span aria-hidden className={cn("grid auto-cols-fr grid-flow-col gap-[3px]", className)}>
      {stages.map((stage) => (
        <Bar key={stage.key} stage={stage} className="h-[5px]" />
      ))}
    </span>
  );
}
