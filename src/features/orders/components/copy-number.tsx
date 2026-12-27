"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** The order number. One press copies it, because shops ask for it in every form. */
export function CopyNumber({ number, className }: { number: string; className?: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={t("Copy order number {number}", { number })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(number);
          setCopied(true);
          toast.success(t("Order number copied"));
        } catch {
          toast.error(t("Your browser does not allow copying. Select the number and copy it yourself."));
        }
      }}
      className={cn(
        "-mx-1.5 inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-sm px-1.5 text-left select-text hover:bg-sunken",
        className,
      )}
    >
      <span className="min-w-0 truncate">{number}</span>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", copied ? "text-accent" : "text-muted")} />
    </button>
  );
}
