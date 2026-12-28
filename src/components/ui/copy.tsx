"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";

/** A text that one press copies. The icon shows that it worked, the message says it. */
export function CopyText({
  text,
  label,
  copied: message,
  className,
  wrap,
}: {
  text: string;
  /** What the button does, for people who do not see the icon. */
  label: string;
  copied: string;
  className?: string;
  /** Long texts run over several lines instead of being cut. */
  wrap?: boolean;
}) {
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
      // The visible text belongs to the name, so it can also be spoken to press the button.
      aria-label={label.includes(text) ? label : `${label}: ${text}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast.success(message);
        } catch {
          toast.error(t("Your browser does not allow copying. Select it and copy it yourself."));
        }
      }}
      className={cn(
        "inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-sm px-1.5 text-left select-text hover:bg-sunken",
        className,
      )}
    >
      <span className={cn("min-w-0", wrap ? "break-words" : "truncate")}>{text}</span>
      <Icon aria-hidden className={cn("size-3.5 shrink-0", copied ? "text-accent" : "text-muted")} />
    </button>
  );
}
