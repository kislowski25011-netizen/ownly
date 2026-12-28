import { Status } from "@/components/ui/feedback";
import type { Account } from "@/features/account/context";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { fileHref, invoiceOf } from "../glance";
import { orderHeadline } from "../lifeline";
import type { Order } from "../queries";
import { CopyNumber } from "./copy-number";
import { OrderLink } from "./order-link";
import { ObjectMorph, Stage } from "./stage";

type Props = { order: Order; account: Pick<Account, "today" | "locale" | "t"> };

const shopAndDay = (order: Order, { t, locale, today }: Props["account"]) =>
  [
    order.retailer.name,
    order.orderedOnKnown ? formatDay(order.orderedOn, locale, today) : t("order date not given"),
  ].join(", ");

/** One purchase: its photo, name, price, shop and what is next. Every tile has the same lines, so rows stay level. */
export function OrderTile({ order, account, place }: Props & { place: number }) {
  const headline = orderHeadline(order, account);
  return (
    <li className="group @container relative isolate min-w-0">
      <ObjectMorph orderId={order.id} size="small">
        <Stage things={order.items} place={place} />
      </ObjectMorph>
      <h3 className="mt-3 truncate text-base leading-snug font-semibold" title={order.title}>
        <OrderLink
          id={order.id}
          things={order.items}
          className="after:absolute after:inset-0 after:z-10 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-accent"
        >
          {order.title}
        </OrderLink>
      </h3>
      <p className="truncate text-sm text-muted">{shopAndDay(order, account)}</p>
      <div className="mt-2.5 flex items-center justify-between gap-3 @max-3xs:block">
        <p className="shrink-0 font-semibold">{formatMoney(order.totalMinor, order.currency, account.locale)}</p>
        {/* Two tiles beside each other on a phone leave little room, so the words may take a second line. */}
        <Status tone={headline.tone} className="h-auto min-h-6 rounded-[12px] py-0.5 leading-tight @max-3xs:mt-1.5">
          {headline.text}
        </Status>
      </div>
    </li>
  );
}

const CELL = "py-2.5 pr-5 align-middle";

/** The same purchases close together, for people who look something up. On a phone the columns fold under the name. */
export function OrderTable({
  orders,
  account,
  caption,
}: {
  orders: Order[];
  account: Props["account"];
  caption: string;
}) {
  const { t, locale, today } = account;
  const head = (text: string, className = "") => (
    <th scope="col" className={`border-b pr-5 pb-2 text-left text-sm font-normal text-muted ${className}`}>
      {text}
    </th>
  );
  return (
    <div className="@container">
      <table className="w-full border-separate border-spacing-0 @3xl:table-fixed">
        <caption className="sr-only">{caption}</caption>
        <thead className="@max-3xl:sr-only">
          <tr>
            {head(t("Product"))}
            {head(t("Order no."), "w-44")}
            {head(t("Ordered"), "w-24")}
            {head(t("Status"), "w-48")}
            {head(t("Invoice"), "w-24")}
            {head(t("Amount"), "w-28 pr-0! text-right")}
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const headline = orderHeadline(order, account);
            const invoice = invoiceOf(order);
            return (
              <tr
                key={order.id}
                className="group relative transition-colors hover:bg-sunken @max-3xl:grid @max-3xl:grid-cols-[minmax(0,1fr)_auto] @max-3xl:border-b [&>td]:border-b @max-3xl:[&>td]:border-0"
              >
                <td className={`${CELL} @max-3xl:row-span-2 @max-3xl:pr-3`}>
                  <span className="flex items-center gap-3.5">
                    <ObjectMorph orderId={order.id} size="small">
                      <Stage things={order.items} size="thumb" className="w-[4.25rem] shrink-0" />
                    </ObjectMorph>
                    <span className="min-w-0">
                      <OrderLink
                        id={order.id}
                        things={order.items}
                        className="line-clamp-2 font-medium break-words after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
                      >
                        {order.title}
                      </OrderLink>
                      <span className="block truncate text-sm text-muted">
                        <span className="@max-3xl:hidden">{order.retailer.name}</span>
                        <span className="@3xl:hidden">{shopAndDay(order, account)}</span>
                      </span>
                    </span>
                  </span>
                </td>
                <td className={`${CELL} text-sm @max-3xl:hidden`}>
                  {order.orderNumber ? (
                    <CopyNumber number={order.orderNumber} className="relative z-10 max-w-44 hover:bg-track/60" />
                  ) : (
                    <span className="text-muted">{t("Not saved")}</span>
                  )}
                </td>
                <td className={`${CELL} text-sm whitespace-nowrap @max-3xl:hidden`}>
                  {order.orderedOnKnown ? formatDay(order.orderedOn, locale, today) : t("Date not given")}
                </td>
                <td className={`${CELL} @max-3xl:order-last @max-3xl:pt-0 @max-3xl:pr-0 @max-3xl:text-right`}>
                  <Status
                    tone={headline.tone}
                    className="whitespace-nowrap @max-3xl:h-auto @max-3xl:min-h-6 @max-3xl:max-w-34 @max-3xl:rounded-[12px] @max-3xl:py-0.5 @max-3xl:text-left @max-3xl:leading-tight @max-3xl:whitespace-normal"
                  >
                    {headline.text}
                  </Status>
                </td>
                <td className={`${CELL} text-sm @max-3xl:hidden`}>
                  {invoice ? (
                    <a
                      href={fileHref(invoice.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="relative z-10 inline-flex min-h-7 items-center underline decoration-line underline-offset-4 hover:decoration-current"
                    >
                      {t("Open||a file")}
                    </a>
                  ) : (
                    <span className="text-muted">{t("None")}</span>
                  )}
                </td>
                <td className={`${CELL} pr-0! text-right font-medium whitespace-nowrap @max-3xl:pb-1`}>
                  {formatMoney(order.totalMinor, order.currency, locale)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
