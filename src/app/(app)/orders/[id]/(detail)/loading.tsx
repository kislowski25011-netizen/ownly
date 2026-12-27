"use client";

import { useT } from "@/i18n/client";
import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/feedback";
import { LifelineMorph } from "@/components/ui/lifeline";

/** Has the shape of an order page, so the line from the list already lands in the right place. */
export default function Loading() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  return (
    <div role="status" aria-label={t("Loading")} className="animate-wait">
      <Skeleton className="my-2 h-6 w-64 max-w-full" />
      <Skeleton className="mb-6 h-5 w-52 sm:mb-8" />
      <Skeleton className="h-6 w-96 max-w-full" />
      <Skeleton className="mt-3 h-4 w-80 max-w-full" />
      <Skeleton className="mt-6 mb-10 h-10 w-44 max-sm:w-full" />
      <LifelineMorph orderId={id} size="large">
        <div className="mb-12 grid h-56 gap-4 sm:h-20 sm:grid-cols-[6rem_6rem_1fr_9rem] sm:gap-1.5 sm:pt-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-full w-1 rounded-none max-sm:ml-1.5 sm:h-1 sm:w-full" />
          ))}
        </div>
      </LifelineMorph>
      <Skeleton className="h-24" />
    </div>
  );
}
