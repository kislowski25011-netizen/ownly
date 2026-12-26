"use client";

import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/dialog";
import { useAction } from "@/components/ui/use-action";
import { loadSampleData, removeSampleData } from "./actions";

export function LoadSamples() {
  const { run, pending } = useAction();
  return (
    <Button
      variant="secondary"
      pending={pending}
      onClick={() => run(loadSampleData, { success: "Sample data loaded", toastError: true })}
    >
      Try with sample data
    </Button>
  );
}

export function RemoveSamples({ quiet }: { quiet?: boolean }) {
  return (
    <ConfirmButton
      trigger={
        <Button variant={quiet ? "quiet" : "secondary"} size="sm">
          Remove sample data
        </Button>
      }
      title="Remove the sample data?"
      confirm="Remove sample data"
      success="Sample data removed"
      action={removeSampleData}
      description="This deletes the example orders with their returns, warranties and invoice. Orders you added yourself stay."
    />
  );
}
