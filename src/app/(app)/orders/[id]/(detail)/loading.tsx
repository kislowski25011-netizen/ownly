"use client";

import { useT } from "@/i18n/client";
import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/feedback";
import { LifelineMorph } from "@/components/ui/lifeline";
import { ObjectMorph, openedOrder, Stage } from "@/features/orders/components/stage";

/** Has the shape of an order page, so the object and the line from a list already land in the right place. */
export default function Loading() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const shown = openedOrder(id);
  return (
    <div role="status" aria-label={t("Loading")}>
      <div className="mb-10 grid gap-x-12 gap-y-6 lg:mb-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)]">
        <ObjectMorph orderId={id} size="large">
          {shown ? (
            <Stage {...shown} orderId={id} large turn={false} />
          ) : (
            <span className="block aspect-4/3 rounded-xl bg-sunken" />
          )}
        </ObjectMorph>
        <div className="animate-wait">
          <Skeleton className="my-2.5 h-5 w-28" />
          <Skeleton className="h-8 w-80 max-w-full" />
          <Skeleton className="mt-3 h-6 w-24" />
          <Skeleton className="mt-6 h-20 w-60" />
          <Skeleton className="mt-8 h-6 w-96 max-w-full" />
          <Skeleton className="mt-6 h-10 w-44 max-sm:w-full" />
        </div>
      </div>
      <div className="animate-wait">
        <Skeleton className="mb-10 h-28 sm:mb-14" />
        <LifelineMorph orderId={id} size="large">
          <div className="mb-12 grid h-56 gap-4 sm:h-20 sm:grid-cols-[6rem_6rem_1fr_9rem] sm:gap-1.5 sm:pt-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-full w-1 rounded-none max-sm:ml-1.5 sm:h-1 sm:w-full" />
            ))}
          </div>
        </LifelineMorph>
      </div>
    </div>
  );
}
