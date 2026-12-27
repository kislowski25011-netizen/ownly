"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/client";
import { message, type PlainMessage } from "@/i18n/translate";
import type { ActionResult } from "@/lib/action-result";
import { askToLogIn, isSignedOut } from "@/lib/signed-out";

/** Runs a Server Action with pending, error and success handling, including a lost connection and an ended session. */
export function useAction() {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const [fields, setFields] = useState<Record<string, string>>({});

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    options: { success?: PlainMessage; onSuccess?: (data: T) => void; toastError?: boolean } = {},
  ) {
    setError(undefined);
    setFields({});
    start(async () => {
      let result: ActionResult<T>;
      const offline = !navigator.onLine;
      try {
        result = await action();
      } catch (cause) {
        unstable_rethrow(cause);
        if (isSignedOut(cause)) {
          result = { ok: false, error: message("You are logged out. What you typed stays here.") };
          askToLogIn(() => run(action, options));
        } else if (offline)
          result = {
            ok: false,
            error: message("You are offline. Nothing was saved. Try again when you are connected."),
          };
        // The answer can get lost after the server has saved, so this must not claim that nothing happened.
        else
          result = {
            ok: false,
            error: message("No answer from the server. It may have been saved anyway. Check before you try again."),
          };
      }
      if (!result) return; // The action redirected.
      if (result.ok) {
        if (options.success) toast.success(t(options.success));
        options.onSuccess?.(result.data);
      } else {
        const text = t.known(result.error, result.values);
        setError(text);
        setFields(result.fields ?? {});
        if (options.toastError) toast.error(text);
      }
    });
  }
  return { run, pending, error, fields };
}

/**
 * React empties a form after its action, also when the action reports a mistake. Submitting by hand keeps what was
 * typed. The form's `action` stays in place, so it also works before the page's scripts have loaded.
 */
export const keepValues = (action: (data: FormData) => void) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  startTransition(() => action(data));
};
