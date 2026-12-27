"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { useT } from "@/i18n/client";
import { localPath } from "@/i18n/config";
import type { PlainMessage } from "@/i18n/translate";
import { addDays, type IsoDate } from "@/lib/dates";
import { formatDate, formatWeekday } from "@/lib/format";
import {
  checkDeadline,
  currentExtensions,
  entryProblem,
  isChecked,
  OLDEST_DELIVERY_DAYS,
  orderDayMatters,
  type EntryProblem,
  type PublicShop,
} from "../shops";
import { DeadlineLines } from "./deadline-lines";

const PROBLEMS: Record<Exclude<EntryProblem, "none">, PlainMessage> = {
  delivered: "Enter the day the parcel arrived.",
  future: "The time only starts when the parcel has arrived.",
  old: "That is more than three years ago. Nothing can be counted from it here.",
  order: "The order date cannot be after the delivery.",
};

export type FormStart = { shop: string; delivered: string; ordered: string; seller: string };

/**
 * A normal form that is answered by the server, so it also works without scripts. With scripts the answer follows every
 * entry at once and the button is not needed. Nothing that is entered here is stored.
 */
export function DeadlineForm({
  shops,
  fixed,
  start,
  today,
}: {
  shops: PublicShop[];
  /** On the page of one shop there is nothing to choose. */
  fixed?: boolean;
  start: FormStart;
  today: IsoDate;
}) {
  const t = useT();
  const [slug, setSlug] = useState(start.shop);
  const [delivered, setDelivered] = useState(start.delivered);
  const [ordered, setOrdered] = useState(start.ordered);
  const [seller, setSeller] = useState(start.seller);

  const shop = shops.find((s) => s.slug === slug) ?? null;
  const asksOrder = shop !== null && orderDayMatters(shop, delivered || today, today);
  const asksSeller = shop !== null && shop.sellers !== "shop";
  const fromBusiness = seller === "business" ? true : seller === "private" ? false : null;
  const orderedOn = asksOrder ? ordered : "";
  const problem = entryProblem(delivered, orderedOn, today);

  return (
    <div>
      <form
        method="get"
        className="grid gap-5 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,16rem))_auto] lg:items-start"
      >
        {!fixed && (
          <Field label={t("Bought from")}>
            {(props) => (
              <Select {...props} name="shop" value={slug} onChange={(e) => setSlug(e.target.value)}>
                <option value="">{t("Any other shop")}</option>
                {shops.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field
          label={t("Delivered on")}
          error={problem !== "none" && problem !== "order" ? t(PROBLEMS[problem]) : undefined}
        >
          {(props) => (
            <Input
              {...props}
              type="date"
              name="delivered"
              required
              min={addDays(today, -OLDEST_DELIVERY_DAYS)}
              max={today}
              value={delivered}
              onChange={(e) => setDelivered(e.target.value)}
            />
          )}
        </Field>
        {asksOrder && (
          <Field
            label={t("Ordered on")}
            hint={
              shop.basis === "delivery"
                ? t("{shop} gives longer for some order days.", { shop: shop.name })
                : shop.basis === "order"
                  ? t("{shop} counts from this day.", { shop: shop.name })
                  : t("{shop} counts from dispatch. To be safe, we count from this day.", { shop: shop.name })
            }
            error={problem === "order" ? t(PROBLEMS.order) : undefined}
          >
            {(props) => (
              <Input
                {...props}
                type="date"
                name="ordered"
                max={delivered || today}
                value={ordered}
                onChange={(e) => setOrdered(e.target.value)}
              />
            )}
          </Field>
        )}
        {asksSeller && (
          <Field label={t("Who sold it?")}>
            {(props) => (
              <Select {...props} name="seller" value={seller} onChange={(e) => setSeller(e.target.value)}>
                <option value="">{t("Please choose")}</option>
                <option value="business">{t("A business")}</option>
                <option value="private">{t("A private person")}</option>
              </Select>
            )}
          </Field>
        )}
        <noscript>
          <Button type="submit" className="mt-7">
            {t("Work out the date")}
          </Button>
        </noscript>
      </form>
      {problem === "none" && (
        <Answer
          shop={shop}
          entries={{ deliveredOn: delivered, orderedOn: orderedOn || null, fromBusiness }}
          seller={asksSeller ? seller : ""}
          today={today}
          linksToShop={!fixed && shop !== null && isChecked(shop)}
        />
      )}
    </div>
  );
}

const link = "underline underline-offset-4 hover:decoration-2";

function Answer({
  shop,
  entries,
  seller,
  today,
  linksToShop,
}: {
  shop: PublicShop | null;
  entries: Parameters<typeof checkDeadline>[1];
  seller: string;
  today: IsoDate;
  linksToShop: boolean;
}) {
  const t = useT();
  const check = checkDeadline(shop, entries, { today, t });
  const { deadline, daysLeft, state, explanation, basis } = check.window;
  const extension = shop
    ? currentExtensions(shop, today).find((p) => {
        const day = p.countedOn === "order" ? entries.orderedOn : entries.deliveredOn;
        return day !== null && day >= p.from && day <= p.to && (p.until === deadline || p.days !== null);
      })
    : undefined;
  const source = extension ?? (shop?.policyUrl ? { url: shop.policyUrl, checkedOn: shop.checkedOn! } : null);
  const calendar = new URLSearchParams({ language: t.language, delivered: entries.deliveredOn });
  if (shop) calendar.set("shop", shop.slug);
  if (entries.orderedOn) calendar.set("ordered", entries.orderedOn);
  if (seller) calendar.set("seller", seller);

  return (
    <div className="mt-10 border-t pt-8">
      <div role="status">
        <p className="text-[1.375rem] leading-[1.75rem] font-semibold tracking-[-0.015em] text-balance sm:text-[1.625rem] sm:leading-[2.125rem]">
          {deadline === null
            ? entries.fromBusiness === false
              ? t("No return date is estimated.")
              : t("Whether you can return it depends on who sold it.")
            : state === "passed"
              ? t("The return window probably ended on {date}.", { date: formatDate(deadline, t.language) })
              : check.orderDateMissing
                ? t("At least until {date}, maybe longer.", { date: formatWeekday(deadline, t.language, today) })
                : t("You can send it back until {date}.", { date: formatWeekday(deadline, t.language, today) })}
        </p>
        <p className="mt-2 max-w-prose text-muted">
          {check.orderDateMissing
            ? t("Estimated with what is certain. Add the order date, then the answer fits {shop} better.", {
                shop: shop!.name,
              })
            : explanation}
        </p>
        {deadline && state !== "passed" && (
          <p className="mt-2 font-medium">
            {daysLeft === 0
              ? t("Estimated. That is today.")
              : t.count(daysLeft!, "Estimated. 1 day left.", "Estimated. {n} days left.")}
          </p>
        )}
      </div>

      <div className="mt-8">
        <DeadlineLines
          check={check}
          deliveredOn={entries.deliveredOn}
          today={today}
          withLegal={basis !== "withdrawal" || state === "passed"}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm">
        {source && (
          <p className="text-muted">
            {t.rich("Source: {link}, checked on {date}.", {
              link: (
                <a href={source.url} target="_blank" rel="noopener noreferrer" className={link}>
                  {t("page of {shop}", { shop: shop!.name })}
                </a>
              ),
              date: formatDate(source.checkedOn, t.language),
            })}
          </p>
        )}
        {shop && linksToShop && (
          <Link href={localPath(`/rueckgabefrist/${shop.slug}`, t.language)} className={link}>
            {t("All about returns to {shop}", { shop: shop.name })}
          </Link>
        )}
        {shop && !shop.policyUrl && shop.sellers === "shop" && (
          <p className="text-muted">
            {t("We could not confirm a longer period on a page of {shop}. Look there before you decide.", {
              shop: shop.name,
            })}
          </p>
        )}
        {deadline && state !== "passed" && (
          // A download, not a page.
          <a href={`/api/calendar/shop?${calendar}`} className={link}>
            {t("Save the date in your calendar")}
          </a>
        )}
      </div>
    </div>
  );
}
