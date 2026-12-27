"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { Period } from "../glance";

/** What was spent in the chosen time, as a figure and as one bar for each part of it. */
export function Spent({
  periods,
  extra,
}: {
  periods: Period[];
  /** What is left of the budget, or what stands out. Only true for the current month. */
  extra: string | null;
}) {
  const t = useT();
  const id = useId();
  const [months, setMonths] = useState(periods[0]!.months);
  const period = periods.find((p) => p.months === months)!;
  const { columns } = period;
  const highest = columns.findIndex((c) => c.share === 1);
  const notes = [...period.notes, ...(months === periods[0]!.months && extra ? [extra] : [])];
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col">
      <div className="flex items-baseline justify-between gap-2 text-sm text-muted">
        <h2 id={id}>
          <Link href="/spending" className="underline-offset-4 hover:text-ink hover:underline">
            {t("Spent")}
          </Link>
        </h2>
        <span className="relative inline-flex items-center rounded-sm text-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
          <span aria-hidden>{period.name}</span>
          <ChevronDown aria-hidden className="ml-1 size-3.5" />
          <select
            aria-label={t("Period||of time")}
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
            className="absolute -inset-1 cursor-pointer opacity-0"
          >
            {periods.map((p) => (
              <option key={p.months} value={p.months}>
                {p.name}
              </option>
            ))}
          </select>
        </span>
      </div>
      <p aria-live="polite" className="mt-1 figure">
        {period.total}
      </p>
      <ul
        key={months}
        aria-label={t("Spent, {period}", { period: period.name })}
        className="mt-auto grid h-18 auto-cols-fr grid-flow-col gap-1.5 pt-3"
      >
        {columns.map((c, i) => (
          <li key={c.id} title={`${c.spoken}: ${c.amount}`} className="flex min-w-0 flex-col justify-end">
            <span className="sr-only">
              {c.spoken}: {c.amount}
            </span>
            <span aria-hidden className="flex min-h-0 flex-1 items-end border-b">
              <span
                className={cn(
                  "block w-full origin-bottom animate-grow rounded-t-[3px]",
                  i === highest ? "bg-ink" : "bg-track",
                )}
                style={{ height: `${c.share && Math.max(4, c.share * 100)}%`, animationDelay: `${i * 35}ms` }}
              />
            </span>
            <span aria-hidden className="mt-1 h-4 text-center text-[0.6875rem] leading-4 whitespace-nowrap text-muted">
              {columns.length > 6 ? c.label.slice(0, 1) : c.label}
            </span>
          </li>
        ))}
      </ul>
      {notes.length > 0 && <p className="mt-2 text-xs text-muted">{notes.join(" ")}</p>}
    </section>
  );
}
