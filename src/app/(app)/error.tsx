"use client";

import { useEffect } from "react";
import { reportError } from "@/features/errors/watch";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => reportError(error), [error]);
  return (
    <div role="alert" className="grid max-w-prose justify-items-start gap-3 py-10">
      <h1 className="text-2xl">{t("This page could not be loaded")}</h1>
      <p className="text-muted">{t("Your data is safe. This is usually a short connection problem.")}</p>
      <Button onClick={() => retry()}>{t("Try again")}</Button>
    </div>
  );
}
