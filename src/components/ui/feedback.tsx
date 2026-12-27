import type { ReactNode } from "react";
import { Text } from "@/i18n/client";
import { EmptyParcel } from "./empty-parcel";
import type { Tone } from "@/features/orders/lifeline";
import { cn } from "@/lib/utils";

const DOT: Record<Tone, string> = {
  neutral: "bg-control",
  accent: "bg-accent-mark",
  transit: "bg-transit-mark",
  warning: "bg-warning-mark",
  danger: "bg-danger-mark",
};
const SOFT: Record<Tone, string> = {
  neutral: "bg-sunken",
  accent: "bg-accent-soft",
  transit: "bg-transit-soft",
  warning: "bg-warning-soft",
  danger: "bg-danger-soft",
};
export const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-muted",
  accent: "text-accent",
  transit: "text-transit",
  warning: "text-warning",
  danger: "text-danger",
};

/** Status is always words. The dot only helps scanning. */
export const Status = ({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) => (
  <span
    className={cn(
      "inline-flex h-6 w-fit items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-medium",
      SOFT[tone],
      TONE_TEXT[tone],
      className,
    )}
  >
    <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
    {children}
  </span>
);

export const Tag = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("inline-flex items-center rounded-sm bg-sunken px-1.5 text-xs text-muted", className)}>
    {children}
  </span>
);
export const SampleTag = () => (
  <Tag>
    <Text of="Sample" />
  </Tag>
);

/** An empty list says what to do first. The parcel stands only where something can be added, not after a search. */
export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="max-w-xl py-2">
      {action && <EmptyParcel className="mb-6 -ml-5" />}
      <h2 className="text-xl">{title}</h2>
      <p className="mt-1 text-muted">{children}</p>
      {action && <div className="mt-5 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("animate-pulse rounded-sm bg-track/60", className)} />
);

export const Notice = ({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "warning" }) => (
  <div
    className={cn(
      "rounded-md px-3.5 py-2.5 text-sm",
      tone === "warning" ? "bg-warning-soft text-ink" : "bg-sunken text-ink",
    )}
  >
    {children}
  </div>
);
