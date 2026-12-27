"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { reportError } from "@/features/errors/watch";
import { useT } from "@/i18n/client";

/** For everything outside the app's own pages, and for an account that could not be loaded. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useT();
  useEffect(() => reportError(error), [error]);
  return (
    <main role="alert" className="mx-auto grid min-h-dvh max-w-lg content-center justify-items-start gap-3 px-6">
      <Logo className="mb-6" />
      <h1 className="text-2xl">{t("This page could not be loaded")}</h1>
      <p className="text-muted">{t("Your data is safe. This is usually a short connection problem.")}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => retry()}>{t("Try again")}</Button>
        <Button asChild variant="secondary">
          <Link href="/">{t("Go to the start page")}</Link>
        </Button>
      </div>
    </main>
  );
}
