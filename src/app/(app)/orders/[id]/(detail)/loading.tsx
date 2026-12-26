"use client";

import { useT } from "@/i18n/client";
import { useParams } from "next/navigation";
import { Skeleton } from "@/components/ui/feedback";
import { LifelineMorph } from "@/components/ui/lifeline";
import { Panel } from "@/components/ui/page";

/** Has the shape of an order page, so the line from the list already lands in the right place. */
export default function Loading() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  return (
    <div role="status" aria-label={t("Loading")}>
      <Skeleton className="mb-2 h-5 w-40" />
      <Skeleton className="mb-3 h-8 w-64 max-w-full" />
      <Skeleton className="mb-8 h-5 w-32" />
      <Panel className="mb-10 p-5 sm:p-7">
        <LifelineMorph orderId={id} size="large">
          <div className="grid h-44 gap-4 sm:h-20 sm:grid-cols-4 sm:gap-1.5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-full w-1.5 sm:h-2 sm:w-full" />
            ))}
          </div>
        </LifelineMorph>
      </Panel>
      <Skeleton className="h-40" />
    </div>
  );
}
