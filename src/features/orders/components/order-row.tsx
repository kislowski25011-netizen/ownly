import type { Account } from "@/features/account/context";
import { Status } from "@/components/ui/feedback";
import { MiniHorizon } from "@/components/ui/horizon";
import { LifelineMorph } from "@/components/ui/lifeline";
import { rowStyle } from "@/components/ui/page";
import { daysBetween } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { AHEAD_DAYS } from "@/lib/timeline";
import { cn } from "@/lib/utils";
import { orderHeadline } from "../lifeline";
import { nextEvent } from "../next-event";
import type { Order } from "../queries";
import { OrderLink } from "./order-link";

/** One order in a list: what it is, what comes next and when, where it stands, what it cost. */
export function OrderRow({ order, account }: { order: Order; account: Pick<Account, "today" | "locale" | "t"> }) {
  const { today, locale, t } = account;
  const headline = orderHeadline(order, account);
  const event = nextEvent(order, today);
  // On a phone the line needs its own space, so it only appears when something ends within the next weeks.
  const soon = event?.end && daysBetween(today, event.end) <= AHEAD_DAYS;
  return (
    <li className="@container">
      <OrderLink
        id={order.id}
        className={cn(
          rowStyle,
          "grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-0.5 py-3 @3xl:h-16 @3xl:grid-cols-[minmax(0,1fr)_12.5rem_13rem_5.5rem] @3xl:gap-x-6 @3xl:py-0",
        )}
      >
        <span className="min-w-0 @max-3xl:contents">
          <span className="block truncate font-medium @max-3xl:col-span-2">{order.title}</span>
          <span className="block truncate text-sm text-muted @max-3xl:row-start-2">
            {order.retailer.name},{" "}
            {order.orderedOnKnown ? formatDay(order.orderedOn, locale, today) : t("order date not given")}
          </span>
        </span>
        <span className="text-right font-medium @max-3xl:col-start-3 @max-3xl:row-start-1 @3xl:order-last">
          {formatMoney(order.totalMinor, order.currency, locale)}
        </span>
        {event?.end ? (
          <LifelineMorph orderId={order.id} size="small">
            <span className={cn("block", soon ? "@max-3xl:col-span-3 @max-3xl:row-start-3" : "@max-3xl:hidden")}>
              <MiniHorizon {...event} today={today} />
            </span>
          </LifelineMorph>
        ) : (
          <span className="@max-3xl:hidden" />
        )}
        <Status
          tone={headline.tone}
          className="whitespace-nowrap @max-3xl:col-span-2 @max-3xl:row-start-2 @max-3xl:justify-self-end"
        >
          {headline.text}
        </Status>
      </OrderLink>
    </li>
  );
}
