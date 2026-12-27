"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Select } from "@/components/ui/field";
import { useT } from "@/i18n/client";
import { localPath } from "@/i18n/config";
import { addDays, type IsoDate } from "@/lib/dates";
import { formatDate, formatWeekday } from "@/lib/format";
import { checkDeadline, VIEW_DAYS, type PublicShop } from "../shops";
import { DeadlineLines } from "./deadline-lines";

/** The middle of the 24 px thumb stands exactly on its day, so the lines above grow out of it. */
const SLIDER = [
  "absolute inset-y-0 -left-3 w-[calc(50%+1.5rem)] cursor-grab appearance-none rounded-md bg-transparent active:cursor-grabbing focus-visible:outline-none",
  "[&:focus-visible::-webkit-slider-thumb]:outline-2 [&:focus-visible::-webkit-slider-thumb]:outline-offset-2 [&:focus-visible::-webkit-slider-thumb]:outline-accent [&:focus-visible::-moz-range-thumb]:outline-2 [&:focus-visible::-moz-range-thumb]:outline-offset-2 [&:focus-visible::-moz-range-thumb]:outline-accent",
  "[&::-webkit-slider-runnable-track]:h-6 [&::-webkit-slider-runnable-track]:bg-transparent [&::-moz-range-track]:bg-transparent",
  "[&::-webkit-slider-thumb]:size-6 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-[5px] [&::-webkit-slider-thumb]:border-ink [&::-webkit-slider-thumb]:bg-canvas",
  "[&::-moz-range-thumb]:box-border [&::-moz-range-thumb]:size-6 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-[5px] [&::-moz-range-thumb]:border-ink [&::-moz-range-thumb]:bg-canvas",
].join(" ");

/** Moves the day a parcel arrived and shows what follows from it. Counts with the same rules as the app. */
export function DeliveryDemo({ shops, today, start }: { shops: PublicShop[]; today: IsoDate; start: string | null }) {
  const t = useT();
  const id = useId();
  const [slug, setSlug] = useState(start ?? "");
  const [daysAgo, setDaysAgo] = useState(12);
  const shop = shops.find((s) => s.slug === slug) ?? null;
  const deliveredOn = addDays(today, -daysAgo);
  const check = checkDeadline(shop, { deliveredOn, orderedOn: null, fromBusiness: null }, { today, t });
  const { deadline, daysLeft, state } = check.window;
  const arrived =
    daysAgo === 0
      ? t("Today")
      : t.count(daysAgo, "Yesterday, {date}", "{n} days ago, {date}", { date: formatDate(deliveredOn, t.language) });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <output htmlFor={`${id}-shop ${id}-day`} className="block min-h-[6.5rem] max-w-[34rem] sm:min-h-0">
          <span className="block text-[1.375rem] leading-[1.75rem] font-semibold tracking-[-0.015em] text-balance sm:text-[1.625rem] sm:leading-[2.125rem]">
            {state === "passed"
              ? t("Too late to send it back. If it breaks, you still have rights.")
              : t("You can send it back until {date}.", { date: formatWeekday(deadline!, t.language, today) })}
          </span>
          <span className="mt-1 block text-muted">
            {state === "passed"
              ? t("The return window probably ended on {date}.", { date: formatDate(deadline!, t.language) })
              : daysLeft === 0
                ? t("Estimated. That is today.")
                : t.count(daysLeft!, "Estimated. 1 day left.", "Estimated. {n} days left.")}
          </span>
        </output>
        <div className="w-full sm:w-60 noscript:hidden">
          <label htmlFor={`${id}-shop`} className="mb-1.5 block text-sm font-medium">
            {t("Bought from")}
          </label>
          <Select id={`${id}-shop`} value={slug} onChange={(e) => setSlug(e.target.value)}>
            <option value="">{t("Any other shop")}</option>
            {shops.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="mt-8 sm:mt-10">
        <DeadlineLines
          check={check}
          deliveredOn={deliveredOn}
          today={today}
          slider={{
            label: (
              <label htmlFor={`${id}-day`} className="font-medium">
                {t("Your parcel arrived")}
                <span className="block text-sm font-normal text-muted sm:hidden" aria-hidden>
                  {arrived}
                </span>
              </label>
            ),
            value: arrived,
            control: (
              <input
                id={`${id}-day`}
                type="range"
                min={-VIEW_DAYS}
                max={0}
                value={-daysAgo}
                onChange={(e) => setDaysAgo(-Number(e.target.value))}
                aria-valuetext={arrived}
                className={SLIDER}
              />
            ),
          }}
        />
      </div>

      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted">
        <p className="flex items-baseline gap-2">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full border-2 border-muted" />
          {t("Estimated for new goods from a business, bought online in Germany.")}
        </p>
        <p>
          {shop
            ? t.rich("{days} according to {link}, checked on {date}.", {
                days: t.count(shop.windowDays!, "1 day", "{n} days"),
                link: (
                  <Link
                    href={localPath(`/rueckgabefrist/${shop.slug}`, t.language)}
                    className="underline underline-offset-4 hover:text-ink"
                  >
                    {shop.name}
                  </Link>
                ),
                date: formatDate(shop.checkedOn!, t.language),
              })
            : t("Counted with the 14 days that the law usually gives you online.")}
        </p>
        <Link
          href={localPath("/rueckgabefrist", t.language)}
          className="text-ink underline underline-offset-4 hover:decoration-2"
        >
          {t("Check another shop or an exact day")}
        </Link>
      </div>
    </div>
  );
}
