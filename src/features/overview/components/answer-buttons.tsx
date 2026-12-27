"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Money, Step } from "@/features/returns/components/return-actions";
import { dismissNotice } from "@/features/settings/actions";
import { useT } from "@/i18n/client";

type Shared = { id: string; today: string; currency: string; locale: string };

/** The two things to do about money that has not come: ask for it, or say that it is there. */
export function MissingMoney({
  refund,
  paidMinor,
  ...shared
}: Shared & { refund: { expectedMinor: number; receivedMinor: number }; paidMinor: number }) {
  const t = useT();
  const router = useRouter();
  const write = `/returns/${shared.id}?write=1`;
  return (
    <>
      <Button asChild>
        <Link href={write}>{t("Write to the shop")}</Link>
      </Button>
      <Money
        {...shared}
        refund={refund}
        paidMinor={paidMinor}
        mode="add"
        label={refund.receivedMinor > 0 ? t("The rest arrived") : t("Money arrived")}
        variant="secondary"
        onAskForRest={() => router.push(write)}
      />
    </>
  );
}

export function SentBack(shared: Shared) {
  const t = useT();
  return <Step {...shared} targets={["shipped"]} label={t("I sent it back")} />;
}

/** Puts the first sentence away, together with everything it speaks about. */
export function Hide({ keys, notice, children }: { keys: string[]; notice: string; children?: ReactNode }) {
  const t = useT();
  const [hidden, hide] = useOptimistic(false);
  const [, start] = useTransition();
  if (hidden) return null;
  return (
    <>
      {children}{" "}
      <button
        type="button"
        aria-label={t("Hide: {notice}", { notice })}
        className="min-h-6 underline decoration-control underline-offset-4 hover:text-ink"
        onClick={() =>
          start(async () => {
            hide(true);
            const results = await Promise.all(keys.map((key) => dismissNotice(key).catch(() => null)));
            if (!results.every((r) => r?.ok)) toast.error(t("The notice could not be dismissed."));
          })
        }
      >
        {t("Hide")}
      </button>
    </>
  );
}
