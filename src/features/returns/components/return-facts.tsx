import Link from "next/link";
import type { ReactNode } from "react";
import { SampleTag } from "@/components/ui/feedback";
import type { Account } from "@/features/account/context";
import { PolicySource } from "@/features/orders/components/policy-source";
import type { Order } from "@/features/orders/queries";
import { formatDate, formatDateTime, formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { RETURN_LABELS } from "../lifecycle";
import type { ReturnRecord } from "../queries";
import { DATE_KINDS, refundWords, termsAreFresh, type Reading } from "../reading";
import { openAmount } from "../refund";

const LINK = "underline decoration-line underline-offset-4 hover:decoration-current";

/** Why the date in the headline is what it is: its kind, how it was worked out, and whether the terms were checked. */
export function DateSource({
  reading: { reason, kind },
  order,
  account,
}: {
  reading: Reading;
  order: Order;
  account: Account;
}) {
  const { t, locale, today } = account;
  const { retailer, returnWindow: w } = order;
  const fromShop = kind === "retailer" && !retailer.own;
  return (
    <section>
      <h2 className="text-2xl">{kind ? t("Where the date comes from") : t("What this means")}</h2>
      {kind && <p className="mt-4 text-lg font-medium">{t(DATE_KINDS[kind].name)}</p>}
      <p className="mt-1 max-w-prose text-lg">{reason}</p>
      {kind === "estimate" && <p className="mt-2 max-w-prose text-muted">{t(DATE_KINDS.estimate.meaning)}</p>}
      {kind && kind !== "estimate" && reason !== w.explanation && w.basis === kind && (
        <p className="mt-2 max-w-prose text-muted">{w.explanation}</p>
      )}
      {fromShop && <PolicySource retailer={retailer} account={account} />}
      {fromShop && !termsAreFresh(retailer.checkedOn, today) && (
        <p className="mt-1 text-sm">
          {retailer.checkedOn
            ? t("We last checked these terms on {date}. They may have changed since.", {
                date: formatDate(retailer.checkedOn, locale),
              })
            : t("We have not checked these terms. Look at the shop's page before you rely on the date.")}
        </p>
      )}
    </section>
  );
}

/** Everything that is saved about a return, or about a purchase that can still go back. What is missing is named. */
export function ReturnFacts({
  order,
  record,
  reading,
  account,
  tagged,
}: {
  order: Order;
  record: ReturnRecord | null;
  reading: Reading;
  account: Account;
  /** There are real purchases too, so this one says that it is an example. */
  tagged: boolean;
}) {
  const { t, locale, today, timezone } = account;
  const day = (d: string) => formatDay(d, locale, today);
  const money = (minor: number) => formatMoney(minor, order.currency, locale);
  const pieces = record
    ? record.items.map((i) => ({ name: i.name, n: i.quantity }))
    : order.items.filter((i) => i.openQuantity > 0).map((i) => ({ name: i.name, n: i.openQuantity }));
  const w = order.returnWindow;
  const rows: [string, ReactNode][] = [
    [
      t("Order||noun"),
      <span key="order" className="flex flex-wrap items-center gap-2">
        <Link href={`/orders/${order.id}`} className={LINK}>
          {order.orderNumber ?? t("Open order")}
        </Link>
        {tagged && order.isSample && <SampleTag />}
      </span>,
    ],
    [
      record ? t("Going back") : t("Can go back"),
      pieces.map((p) => (p.n > 1 ? `${p.n} x ${p.name}` : p.name)).join(", "),
    ],
    [t("Shop"), order.retailer.name],
    [t("Ordered on"), order.orderedOnKnown ? day(order.orderedOn) : t("Date not given")],
    [t("Arrived"), order.deliveredOn ? day(order.deliveredOn) : t("Date not given")],
    [
      t("Return by"),
      w.deadline ? (w.estimated ? t("{date}, estimated", { date: day(w.deadline) }) : day(w.deadline)) : t("Not known"),
    ],
    [t("Kind of date"), t(DATE_KINDS[w.basis].name)],
    ...(record
      ? ([
          [t("Status"), t(RETURN_LABELS[record.status])],
          [
            t("Posted"),
            record.shippedOn
              ? [day(record.shippedOn), record.carrier && t.known(record.carrier), record.trackingNumber]
                  .filter(Boolean)
                  .join(", ")
              : t("Not entered"),
          ],
          [t("Expected||amount"), record.refund ? money(record.refund.expectedMinor) : t("Not known")],
          ...(record.refund && openAmount(record.refund) > 0 && record.refund.receivedMinor > 0
            ? [[t("Still missing"), money(openAmount(record.refund))]]
            : []),
          [t("Refund"), refundWords(record, account)],
          ...(record.askedOn ? [[t("Asked the shop"), day(record.askedOn)]] : []),
          ...(record.reason ? [[t("Reason"), t.known(record.reason)]] : []),
        ] as [string, ReactNode][])
      : []),
    [t("Next step"), reading.next],
    [t("Last change"), formatDateTime(record?.updatedAt ?? order.updatedAt, timezone, locale)],
  ];
  return (
    <section>
      <h2 className="text-2xl">{t("Details")}</h2>
      <dl className="mt-4 divide-y">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-5 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
