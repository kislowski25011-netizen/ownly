import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Account } from "@/features/account/context";
import { ReminderNote } from "@/features/reminders/components/reminder-note";
import { canStillGoBack } from "@/features/returns/pieces";
import { arrivalDay } from "@/features/tracking/arrival";
import { formatDay } from "@/lib/format";
import { answerFor } from "../answer";
import type { Order } from "../queries";
import { AnswerHeading } from "./answer-heading";
import { ConfirmArrival, KeepOrder, MarkDelivered, SellerQuestion } from "./order-actions";
import { PolicySource } from "./policy-source";

/** "What can I do now?": one sentence, its reason and one main button. */
export function OrderAnswer({ order, account }: { order: Order; account: Account }) {
  const { t, today, locale, timezone } = account;
  const answer = answerFor(order, account);
  const { situation, returnId } = answer;
  const w = order.returnWindow;
  const arrival = {
    id: order.id,
    today,
    orderedOn: order.orderedOnKnown ? order.orderedOn : "2000-01-01",
    parcels: order.shipments.length,
  };
  const link = (href: string, label: string, variant?: "secondary" | "quiet") => (
    <Button asChild variant={variant}>
      <Link href={href}>{label}</Link>
    </Button>
  );
  const help = `/orders/${order.id}/help`;

  const actions = {
    cancelled: null,
    nothing: null,
    confirm_arrival: () => {
      const reported = arrivalDay(
        order.shipments.flatMap((s) => s.events),
        timezone,
      );
      const day = reported && reported <= today && reported >= arrival.orderedOn ? reported : today;
      return <ConfirmArrival {...arrival} day={day} dayText={formatDay(day, locale, today)} />;
    },
    overdue: () => (
      <>
        {link(`${help}?about=missing`, t("Write to the shop"))}
        <MarkDelivered {...arrival} variant="secondary" />
      </>
    ),
    arriving: () => <MarkDelivered {...arrival} />,
    send_return: () => link(`/returns/${returnId}`, t("Open return")),
    ask_for_money: () => (
      <>
        {link(`/returns/${returnId}?write=1`, t("Write to the shop"))}
        {link(`/returns/${returnId}`, t("Open return"), "secondary")}
        {canStillGoBack(order) && link(`/orders/${order.id}/return`, t("Send back the rest"), "secondary")}
      </>
    ),
    wait_for_money: () => link(`/returns/${returnId}`, t("Open return")),
    can_return: () => (
      <>
        {link(`/orders/${order.id}/return`, t("Start return"))}
        <KeepOrder id={order.id} kept={false} />
      </>
    ),
    kept: () => (["open", "due_soon"].includes(w.state) ? <KeepOrder id={order.id} kept /> : null),
    ask_seller: () => <SellerQuestion id={order.id} />,
    unknown_period: () => (
      <>
        {link(`/orders/${order.id}/edit`, t("Enter the shop's date"))}
        {link(`/orders/${order.id}/return`, t("Start return"), "secondary")}
      </>
    ),
    has_rights: () => link(`${help}?about=broken`, t("Something is broken")),
  }[situation];

  return (
    <section aria-label={t("What can I do now?")} className="mb-10 max-w-3xl">
      <AnswerHeading situation={situation} className="text-xl font-semibold text-balance">
        {answer.title}
      </AnswerHeading>
      <p className="mt-2 max-w-[64ch] text-sm text-muted">{answer.reason}</p>
      {situation === "can_return" && w.estimated && (
        <div className="max-w-prose">
          {order.retailer.windowDays !== null && !order.retailer.own && w.basis === "retailer" && (
            <PolicySource retailer={order.retailer} account={account} />
          )}
          <p className="mt-1 text-sm">
            <Link
              href={`/orders/${order.id}/edit`}
              className="inline-block min-h-6 underline decoration-line underline-offset-4 hover:decoration-current"
            >
              {t("Enter the shop's date")}
            </Link>
          </p>
        </div>
      )}
      <div className="mt-5 flex flex-wrap gap-2 max-sm:[&>*:first-child]:w-full max-sm:[&>*:last-child]:grow">
        {actions?.()}
        {situation !== "cancelled" && link(help, t("Something is wrong"), "quiet")}
      </div>
      {situation === "can_return" && (
        <div className="mt-4">
          <ReminderNote
            account={account}
            by={w.deadline!}
            days={account.reminderDays}
            calendar={`/api/calendar?order=${order.id}`}
            sample={order.isSample}
          />
        </div>
      )}
    </section>
  );
}
