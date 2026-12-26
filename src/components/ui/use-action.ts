"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

/** Runs a Server Action with pending, error and success handling, including a lost connection. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    options: { success?: string; onSuccess?: (data: T) => void; toastError?: boolean } = {},
  ) {
    setError(undefined);
    setFields({});
    start(async () => {
      let result: ActionResult<T>;
      try {
        result = await action();
      } catch (cause) {
        unstable_rethrow(cause);
        result = { ok: false, error: "No connection to the server. Nothing was changed. Try again." };
      }
      if (!result) return; // The action redirected.
      if (result.ok) {
        if (options.success) toast.success(options.success);
        options.onSuccess?.(result.data);
      } else {
        setError(result.error);
        setFields(result.fields ?? {});
        if (options.toastError) toast.error(result.error);
      }
    });
  }
  return { run, pending, error, fields };
}
