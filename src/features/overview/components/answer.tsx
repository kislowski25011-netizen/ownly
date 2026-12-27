import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { Account } from "@/features/account/context";
import type { OverviewAnswer } from "@/features/insights/answer";
import { AnswerHeading } from "@/features/orders/components/answer-heading";
import { ConfirmArrival, KeepOrder, MarkDelivered } from "@/features/orders/components/order-actions";
import type { Order } from "@/features/orders/queries";
import { arrivalDay } from "@/features/tracking/arrival";
import { formatDay } from "@/lib/format";
import { Hide, MissingMoney, SentBack } from "./answer-buttons";

/** What needs doing today, in at most two sentences, with the reason and the way to do it. */
export function OverviewAnswerView({
  answer,
  orders,
  account,
}: {
  answer: OverviewAnswer;
  orders: Order[];
  account: Account;
}) {
  const { t } = account;
  const { first, second, reason, gap, keys } = answer;
  const more = "underline decoration-control underline-offset-4 hover:text-ink";
  return (
    <section>
      <div aria-live="polite">
        <AnswerHeading
          level="h1"
          situation={first}
          className="text-2xl tracking-[-0.022em] break-words tall:lg:text-answer short:text-[1.625rem] short:leading-8"
        >
          {first}
          {second && (
            <span className="block text-muted max-lg:mt-1 max-lg:text-lg max-lg:tracking-normal"> {second}</span>
          )}
        </AnswerHeading>
      </div>
      {(reason || keys.length > 0) && (
        <p className="mt-3 max-w-[64ch] text-muted short:mt-2 short:text-sm">
          {keys.length > 0 ? (
            <Hide keys={keys} notice={first}>
              {reason}
            </Hide>
          ) : (
            reason
          )}
        </p>
      )}
      {gap && (
        <p className="mt-3 max-w-[64ch] text-muted short:mt-2 short:text-sm">
          {gap.text}{" "}
          <Link href={gap.href} className={more}>
            {gap.href.endsWith("/edit") ? t("Enter date") : t("See orders")}
          </Link>
        </p>
      )}
      {answer.action && (
        <div className="mt-5 flex flex-wrap gap-2 sm:mt-6 short:mt-3 max-sm:[&>*:first-child]:flex-1">
          <Actions action={answer.action} orders={orders} account={account} />
        </div>
      )}
    </section>
  );
}

function Actions({
  action,
  orders,
  account,
}: {
  action: NonNullable<OverviewAnswer["action"]>;
  orders: Order[];
  account: Account;
}) {
  const { t, today, locale, timezone } = account;
  const link = (href: string, label: string) => (
    <Button asChild>
      <Link href={href}>{label}</Link>
    </Button>
  );
  if (action.type === "open_returns") return link("/returns", t("See returns"));
  if (action.type === "declare") return link(`/returns/${action.returnId}?write=1`, t("Write to the shop"));
  if (action.type === "send")
    return <SentBack id={action.returnId} today={today} currency={account.currency} locale={locale} />;
  const order = orders.find((o) => o.id === action.orderId);
  if (!order) return null;
  const arrival = {
    id: order.id,
    today,
    orderedOn: order.orderedOnKnown ? order.orderedOn : "2000-01-01",
    parcels: order.shipments.length,
  };
  switch (action.type) {
    case "ask_for_money": {
      const refund = order.refunds.find((r) => r.returnId === action.returnId);
      return (
        <MissingMoney
          id={action.returnId}
          today={today}
          currency={order.currency}
          locale={locale}
          refund={refund ?? { expectedMinor: 0, receivedMinor: 0 }}
          paidMinor={order.totalMinor}
        />
      );
    }
    case "open_order":
      return link(`/orders/${order.id}`, t("Open order"));
    case "missing":
      return (
        <>
          {link(`/orders/${order.id}/help?about=missing`, t("Write to the shop"))}
          <MarkDelivered {...arrival} variant="secondary" />
        </>
      );
    case "delivered":
      return <MarkDelivered {...arrival} />;
    case "confirm_arrival": {
      const reported = arrivalDay(
        order.shipments.flatMap((s) => s.events),
        timezone,
      );
      const day = reported && reported <= today && reported >= arrival.orderedOn ? reported : today;
      return <ConfirmArrival {...arrival} day={day} dayText={formatDay(day, locale, today)} />;
    }
    case "start_return":
      return (
        <>
          {link(`/orders/${order.id}/return`, t("Start return"))}
          <KeepOrder id={order.id} kept={false} />
        </>
      );
  }
}
