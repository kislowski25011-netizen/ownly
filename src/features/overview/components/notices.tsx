"use client";

import { useT } from "@/i18n/client";
import { CalendarClock, CircleAlert, FileSearch, PackageCheck, Undo2, Wallet, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/ui/page";
import type { Notice } from "@/features/insights/insights";
import { dismissNotice } from "@/features/settings/actions";
import { cn } from "@/lib/utils";

const ICONS: Record<Notice["kind"], LucideIcon> = {
  return_deadline: CalendarClock,
  refund: CircleAlert,
  return_to_send: Undo2,
  delivery: PackageCheck,
  budget: Wallet,
  review: FileSearch,
};

export function NoticeList({ notices }: { notices: Notice[] }) {
  const t = useT();
  const [visible, hide] = useOptimistic(notices, (state, key: string) => state.filter((n) => n.key !== key));
  const [, start] = useTransition();
  const dismiss = (key: string) =>
    start(async () => {
      hide(key);
      const result = await dismissNotice(key).catch(() => null);
      if (!result?.ok) toast.error(t("The notice could not be dismissed."));
    });
  if (visible.length === 0)
    return (
      <p className="rounded-lg border border-dashed border-control/50 px-5 py-4 text-muted">
        {t("Nothing needs you right now. Deadlines and open refunds will show up here.")}
      </p>
    );
  return (
    <Panel>
      <ul className="divide-y">
        {visible.map((n) => {
          const Icon = ICONS[n.kind];
          return (
            <li key={n.key} className="flex items-center gap-1 pr-2">
              <Link
                href={n.href}
                className="flex min-w-0 flex-1 items-start gap-3.5 rounded-lg px-4 py-3.5 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
              >
                <Icon
                  aria-hidden
                  className={cn("mt-0.5 size-5 shrink-0", n.urgency === "high" ? "text-danger" : "text-warning")}
                  strokeWidth={1.8}
                />
                <span className="min-w-0">
                  <span className="block font-medium">{n.title}</span>
                  <span className="block text-sm text-muted">{n.detail}</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => dismiss(n.key)}
                aria-label={t("Dismiss: {notice}", { notice: n.title })}
                className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
