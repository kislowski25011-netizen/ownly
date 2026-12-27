"use client";

import { useT } from "@/i18n/client";
import { useAction } from "@/components/ui/use-action";
import { setEmailReminders } from "../actions";

/** Off until chosen. The switch for it is also in the settings. */
export function EmailMe() {
  const t = useT();
  const { run, pending } = useAction();
  return (
    <button
      type="button"
      disabled={pending}
      className="min-h-6 underline decoration-line underline-offset-4 hover:decoration-current disabled:opacity-55"
      onClick={() => run(() => setEmailReminders(true), { success: "Email reminders are on", toastError: true })}
    >
      {t("Also remind me by email")}
    </button>
  );
}
