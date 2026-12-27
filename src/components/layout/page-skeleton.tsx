"use client";

import { usePathname } from "next/navigation";
import { Skeleton } from "@/components/ui/feedback";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

const WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-4/5", "w-1/3", "w-full"];

const Rows = ({ n, className }: { n: number; className: string }) => (
  <div className="grid">
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className={cn("flex items-center gap-6", className)}>
        <Skeleton className="h-4 w-40 shrink-0" />
        <Skeleton className={cn("h-1 max-w-xs rounded-full", WIDTHS[i % WIDTHS.length])} />
      </div>
    ))}
  </div>
);
const Heading = () => <Skeleton className="my-2 h-6 w-44" />;

/** Each kind of page keeps its places while it loads, so nothing jumps when the content arrives. */
export function PageSkeleton() {
  const t = useT();
  const [, area] = usePathname().split("/");
  return (
    <div role="status" className="animate-wait">
      <span className="sr-only">{t("Loading")}</span>
      {area === "overview" ? (
        <div className="lg:pt-2">
          <Skeleton className="my-1 h-6 w-4/5 max-w-lg lg:h-9" />
          <Skeleton className="mt-3 h-6 w-3/5 max-w-md lg:h-9" />
          <Skeleton className="mt-5 h-4 w-64" />
          <Skeleton className="mt-6 h-10 w-44" />
          <div className="mt-16 sm:mt-20">
            <Rows
              n={6}
              className="h-[60px] max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:gap-3 lg:h-14"
            />
          </div>
        </div>
      ) : area === "orders" || area === "documents" ? (
        <>
          <Heading />
          <Skeleton className="mt-6 h-10 max-w-md sm:mt-8" />
          <div className="mt-20 sm:mt-24">
            <Rows n={7} className="h-16" />
          </div>
        </>
      ) : area === "spending" ? (
        <>
          <Heading />
          <Skeleton className="mt-8 h-9 w-40" />
          <Skeleton className="mt-6 h-1 max-w-md" />
          <Skeleton className="mt-20 h-40" />
        </>
      ) : (
        <>
          <Heading />
          <div className="mt-10">
            <Rows n={5} className="h-14" />
          </div>
        </>
      )}
    </div>
  );
}
