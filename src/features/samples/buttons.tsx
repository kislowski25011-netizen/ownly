"use client";

import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { loadSampleData, removeSampleData } from "./actions";

export function LoadSamples() {
  const t = useT();
  const { run, pending } = useAction();
  return (
    <Button
      variant="secondary"
      pending={pending}
      onClick={() => run(loadSampleData, { success: "Sample data loaded", toastError: true })}
    >
      {t("Try with sample data")}
    </Button>
  );
}

export function RemoveSamples({ quiet }: { quiet?: boolean }) {
  const t = useT();
  return (
    <ConfirmButton
      trigger={
        <Button
          variant={quiet ? "quiet" : "secondary"}
          size={quiet ? "sm" : undefined}
          aria-label={quiet ? t("Remove sample data") : undefined}
        >
          {quiet && <span className="sm:hidden">{t("Remove")}</span>}
          <span className={quiet ? "max-sm:hidden" : undefined}>{t("Remove sample data")}</span>
        </Button>
      }
      title={t("Remove the sample data?")}
      confirm={t("Remove sample data")}
      success="Sample data removed"
      action={removeSampleData}
      description={t(
        "This deletes the example orders with their returns, warranties and invoice. Orders you added yourself stay.",
      )}
    />
  );
}
