import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy";
import { Notice, SampleTag, Status } from "@/components/ui/feedback";
import type { Account } from "@/features/account/context";
import { ConfirmArrival, MarkDelivered } from "@/features/orders/components/order-actions";
import type { Order } from "@/features/orders/queries";
import type { PlainMessage } from "@/i18n/translate";
import { formatDateTime, formatDay, formatWeekday } from "@/lib/format";
import { cn } from "@/lib/utils";
import { arrivalDay } from "../arrival";
import { carrierName, eventText, SHIPMENT_LABELS } from "../carriers";
import type { DeliveryFacts, Stage, Step } from "../delivery";
import { toParcelView } from "../view";
import { AddParcel, ParcelControls } from "./parcel";

/** What a status means, in words that need no parcel knowledge. */
const MEANING: Record<Stage, PlainMessage> = {
  ordered: "The shop has your order. Nothing says yet that it was sent.",
  announced: "The shop has told the carrier about the parcel. The carrier may not have it yet.",
  in_transit: "The carrier has the parcel and is moving it on.",
  out_for_delivery: "The parcel is in the van and should be brought to you on this trip.",
  ready_for_pickup: "The parcel waits at a shop or a locker. Take your ID with you.",
  delivered: "The parcel was handed over. The return window usually counts from the last item.",
  problem: "Something holds the parcel up. The carrier's page usually says what.",
};
const DATE_KINDS = {
  confirmed: { tone: "accent", word: "Confirmed" },
  estimated: { tone: "transit", word: "Estimated" },
  none: { tone: "neutral", word: "Not available" },
} as const;

export function DeliveryPanel({
  order,
  shipment,
  facts,
  account,
  tagged,
}: {
  order: Order;
  shipment: Order["shipments"][number] | null;
  facts: DeliveryFacts;
  account: Account;
  /** There are real purchases too, so the note above the page does not say which ones are examples. */
  tagged: boolean;
}) {
  const { t, locale, today, timezone } = account;
  const { stage, date } = facts;
  const carrier = shipment && t.known(carrierName(shipment.carrier));
  const day = date.day && formatWeekday(date.day, locale, today);
  const waiting = order.status === "ordered" || order.status === "shipped";
  const all = order.shipments;
  // Every parcel is there, only the order does not know it yet.
  const complete = waiting && all.length > 0 && all.every((s) => s.status === "delivered");
  const reported = arrivalDay(all.flatMap((s) => s.events), timezone); // prettier-ignore
  const arrivedOn = reported && reported <= today && reported >= order.orderedOn ? reported : today;
  const kind = DATE_KINDS[date.kind];
  const rows: [string, ReactNode][] = [
    [t("Shop"), order.retailer.name],
    [t("Carrier"), carrier ?? t("Not known yet")],
    [
      t("Tracking number"),
      shipment?.trackingNumber ? (
        <CopyText
          key="number"
          text={shipment.trackingNumber}
          label={t("Copy tracking number")}
          copied={t("Tracking number copied")}
          className="-ml-1.5"
        />
      ) : (
        t("Not saved")
      ),
    ],
    [t("Last status"), facts.lastAt ? formatDateTime(facts.lastAt, timezone, locale) : t("No status yet")],
    ...(facts.took !== null
      ? ([[t("From order to door"), t.count(facts.took, "1 day", "{n} days")]] as [string, ReactNode][])
      : []),
  ];

  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Status tone={facts.lateDays ? "warning" : kind.tone}>
            {t("Delivery date: {kind}", { kind: t(kind.word).toLocaleLowerCase(locale) })}
          </Status>
          {tagged && order.isSample && <SampleTag />}
        </div>
        <h2 className="mt-3 text-2xl">
          {date.kind === "confirmed"
            ? t("Arrived on {date}", { date: day! })
            : stage === "delivered"
              ? t("Arrived, the day is not known")
              : stage === "ready_for_pickup"
                ? t("Ready for you to pick up")
                : date.kind === "estimated"
                  ? facts.lateDays
                    ? t("Was expected on {date}", { date: day! })
                    : t("Expected on {date}", { date: day! })
                  : t("No delivery date yet")}
        </h2>
        <p className="mt-2 max-w-prose text-muted">{t(MEANING[stage])}</p>

        {(facts.lateDays > 0 || facts.stale) && (
          <div className="mt-4 grid max-w-prose gap-2">
            {facts.lateDays > 0 && (
              <Notice tone="warning">
                {t.count(facts.lateDays, "1 day later than expected.", "{n} days later than expected.")}{" "}
                <Link href={`/orders/${order.id}/help?about=missing`} className="underline underline-offset-4">
                  {t("Write to the shop")}
                </Link>
              </Notice>
            )}
            {facts.stale && (
              <Notice>
                {t("This status is from {date} and may be out of date.", {
                  date: formatDateTime(shipment!.syncedAt ?? facts.lastAt!, timezone, locale),
                })}
              </Notice>
            )}
          </div>
        )}

        {complete && (
          <div className="mt-6">
            <p className="font-medium">{t("Has everything arrived?")}</p>
            <p className="text-sm text-muted">{t("The return window starts with the last item.")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <ConfirmArrival
                id={order.id}
                orderedOn={order.orderedOn}
                today={today}
                parcels={all.length}
                day={arrivedOn}
                dayText={formatDay(arrivedOn, locale, today)}
              />
            </div>
          </div>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {waiting && !complete && (
            <MarkDelivered id={order.id} orderedOn={order.orderedOn} today={today} parcels={all.length} />
          )}
          <Button asChild variant="secondary">
            <Link href={`/orders/${order.id}`}>
              {t("Open order")}
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {shipment && <ParcelControls parcel={toParcelView(shipment, order, account)} />}
          {waiting && <AddParcel orderId={order.id} quiet />}
        </div>
      </div>

      <div className="grid min-w-0 content-start gap-8">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2.5">
          {rows.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <section>
          <h3 className="text-lg">{t("What has happened")}</h3>
          {facts.steps.length === 0 ? (
            <p className="mt-2 text-muted">
              {t("Nothing has been recorded yet. The first status you set, or a mail from the shop, starts the list.")}
            </p>
          ) : (
            <ol className="mt-3">
              {facts.steps.map((step, i) => (
                <StepRow
                  key={step.id}
                  step={step}
                  last={i === facts.steps.length - 1}
                  account={account}
                  carrier={carrier}
                />
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function StepRow({
  step,
  last,
  account,
  carrier,
}: {
  step: Step;
  last: boolean;
  account: Account;
  carrier: string | null;
}) {
  const { t, locale, timezone, today } = account;
  const [text, when, who] =
    step.kind === "event"
      ? [
          [eventText(t, step.event), step.event.location].filter(Boolean).join(", "),
          formatDateTime(step.event.at, timezone, locale),
          step.event.source === "user" ? t("entered by you") : t("reported by {carrier}", { carrier: carrier ?? "" }),
        ]
      : step.kind === "status"
        ? [t(SHIPMENT_LABELS[step.status]), formatDateTime(step.at, timezone, locale), t("saved status")]
        : [
            t(step.kind === "ordered" ? "Ordered" : SHIPMENT_LABELS.delivered),
            formatDay(step.day, locale, today),
            t("from the order"),
          ];
  return (
    <li className="relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 pb-5 pl-7 last:pb-0">
      <span
        aria-hidden
        className={cn("absolute top-1.5 left-0 size-3 rounded-full", last ? "bg-ink ring-4 ring-ink/10" : "bg-ink")}
      />
      {!last && <span aria-hidden className="absolute top-3 bottom-[-0.375rem] left-1 w-1 bg-ink" />}
      <span className={cn("min-w-0 break-words", last && "font-medium")}>{text}</span>
      <time className="text-muted">{when}</time>
      <span className="col-span-2 text-sm text-muted">{who}</span>
    </li>
  );
}
