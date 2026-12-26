import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Text } from "@/i18n/client";
import type { Tone } from "@/features/orders/lifeline";
import { cn } from "@/lib/utils";

const DOT: Record<Tone, string> = {
  neutral: "bg-control",
  accent: "bg-accent",
  transit: "bg-transit",
  warning: "bg-warning",
  danger: "bg-danger",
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
  <span className={cn("inline-flex items-center gap-2 text-sm", TONE_TEXT[tone], className)}>
    <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", DOT[tone])} />
    {children}
  </span>
);

export const Tag = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className={cn("inline-flex items-center rounded-sm border border-line px-1.5 text-xs text-muted", className)}>
    {children}
  </span>
);
export const SampleTag = () => (
  <Tag>
    <Text of="Sample" />
  </Tag>
);

export function Empty({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-lg border border-dashed border-control/50 p-6 sm:flex-row sm:p-8">
      <Icon aria-hidden className="size-6 shrink-0 text-muted" strokeWidth={1.6} />
      <div className="grid gap-1">
        <h2 className="text-lg">{title}</h2>
        <p className="max-w-prose text-muted">{children}</p>
        {action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
      </div>
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("animate-pulse rounded-md bg-sunken", className)} />
);

export function PageSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" className="grid gap-8">
      <span className="sr-only">
        <Text of="Loading" />
      </span>
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    </div>
  );
}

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
