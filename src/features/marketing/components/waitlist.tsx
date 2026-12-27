"use client";

import { useT } from "@/i18n/client";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { keepValues } from "@/components/ui/use-action";
import { joinWaitlist } from "../actions";

export function Waitlist() {
  const t = useT();
  const [state, action, pending] = useActionState(joinWaitlist, null);
  if (state?.ok)
    return (
      <p role="status" className="animate-rise font-medium">
        {t("You are on the list. We write once, when OWNLY AI opens.")}
      </p>
    );
  const error = state && !state.ok ? (state.fields?.email ?? state.error) : undefined;
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="max-w-md">
      <label htmlFor="waitlist-email" className="mb-1.5 block text-sm font-medium">
        {t("Email")}
      </label>
      <div className="flex gap-2">
        <Input
          id="waitlist-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby="waitlist-note"
          className="h-11"
        />
        <input
          type="text"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          className="absolute -left-[9999px]"
        />
        <Button type="submit" variant="secondary" pending={pending} className="h-11">
          {t("Notify me")}
        </Button>
      </div>
      <p id="waitlist-note" className={error ? "mt-2 text-sm text-danger" : "mt-2 text-sm text-muted"}>
        {error ? t.known(error) : t("Used for this one message. Nothing else.")}
      </p>
    </form>
  );
}
