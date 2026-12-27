import type { Account } from "@/features/account/context";
import { SampleTag, Status } from "@/components/ui/feedback";
import { LifelineMorph, MiniLifeline } from "@/components/ui/lifeline";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { buildLifeline, orderHeadline } from "../lifeline";
import type { Order } from "../queries";
import { OrderLink } from "./order-link";

/** One order in any list: what it is, where it stands, what it cost. */
export function OrderRow({ order, account }: { order: Order; account: Pick<Account, "today" | "locale" | "t"> }) {
  const headline = orderHeadline(order, account);
  return (
    <li className="@container">
      <OrderLink
        id={order.id}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-4 py-3.5 transition-colors hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5 @2xl:grid-cols-[minmax(0,1fr)_7.5rem_13rem_6.5rem]"
      >
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{order.title}</span>
            {order.isSample && <SampleTag />}
          </span>
          <span className="block truncate text-sm text-muted">
            {order.retailer.name},{" "}
            {order.orderedOnKnown
              ? formatDay(order.orderedOn, account.locale, account.today)
              : account.t("order date not given")}
          </span>
        </span>
        <span className="text-right font-medium @2xl:order-last">
          {formatMoney(order.totalMinor, order.currency, account.locale)}
        </span>
        <LifelineMorph orderId={order.id} size="small">
          <MiniLifeline
            stages={buildLifeline(order, account)}
            className="w-24 @max-2xl:col-start-2 @max-2xl:row-start-2 @max-2xl:w-20 @max-2xl:justify-self-end"
          />
        </LifelineMorph>
        <Status tone={headline.tone} className="@max-2xl:row-start-2">
          {headline.text}
        </Status>
      </OrderLink>
    </li>
  );
}
