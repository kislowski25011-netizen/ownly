"use client";

import { CopyText } from "@/components/ui/copy";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** The order number. One press copies it, because shops ask for it in every form. */
export function CopyNumber({ number, className }: { number: string; className?: string }) {
  const t = useT();
  return (
    <CopyText
      text={number}
      label={t("Copy order number {number}", { number })}
      copied={t("Order number copied")}
      className={cn("-mx-1.5", className)}
    />
  );
}
