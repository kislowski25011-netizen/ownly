"use client";

import { useT } from "@/i18n/client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/field";
import { useAction } from "@/components/ui/use-action";
import { unsubscribe } from "./actions";

export function UnsubscribeForm({ user, token }: { user: string; token: string }) {
  const t = useT();
  const { run, pending, error } = useAction();
  const [done, setDone] = useState(false);
  if (done)
    return (
      <div role="status">
        <h1 className="text-2xl">{t("Reminders are off")}</h1>
        <p className="mt-2 text-muted">
          {t("You will get no more reminder emails. Deadlines still show up in the app.")}
        </p>
      </div>
    );
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl">{t("Stop email reminders?")}</h1>
        <p className="mt-2 text-muted">{t("Return deadlines and open refunds will then only show up in the app.")}</p>
      </div>
      <FormError>{error}</FormError>
      <Button pending={pending} onClick={() => run(() => unsubscribe(user, token), { onSuccess: () => setDone(true) })}>
        {t("Stop reminders")}
      </Button>
    </div>
  );
}
