import Link from "next/link";
import type { ReactNode } from "react";
import { Tag } from "@/components/ui/feedback";
import type { Account } from "@/features/account/context";
import { formatDate, formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { itemFacts, type ItemFact } from "../item-facts";
import type { Stage as LifelineStage } from "../lifeline";
import type { Order } from "../queries";
import { AddCredit, RemoveCredit } from "./order-actions";
import { PhotoButton } from "./photo-button";
import { Stage } from "./stage";

const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={cn("flex items-baseline justify-between gap-4", strong ? "font-semibold" : "text-sm text-muted")}>
    <dt>{label}</dt>
    <dd className="whitespace-nowrap">{children}</dd>
  </div>
);

const link = "underline decoration-line underline-offset-4 hover:decoration-current";

/** What is saved about one product, line by line, with its files. */
const Facts = ({ facts, name, t }: { facts: ItemFact[]; name: string; t: Account["t"] }) => (
  <dl className="mt-2.5 grid gap-0.5 text-sm">
    {facts.map(({ key, label, value, href, file }) => (
      <div key={key} className="flex items-baseline justify-between gap-4">
        <dt className="shrink-0 text-muted">{t(label)}</dt>
        <dd className="flex min-w-0 flex-wrap justify-end gap-x-3 text-right">
          {href ? (
            <Link href={href} className={link}>
              {value}
            </Link>
          ) : (
            value && <span>{value}</span>
          )}
          {file && (
            <a
              href={file.href}
              target="_blank"
              rel="noreferrer"
              aria-label={`${t(file.label)}: ${name}`}
              className={link}
            >
              {t(file.label)}
            </a>
          )}
        </dd>
      </div>
    ))}
  </dl>
);

/**
 * What was bought and what it cost, as the slip of paper people know. It shows what the person saved and is not the
 * shop's receipt, so it carries no logo, no tax lines and no bar code.
 */
export function Receipt({
  order,
  names,
  stages,
  account,
}: {
  order: Order;
  names: Map<string, string>;
  stages: LifelineStage[];
  account: Account;
}) {
  const { t, locale, today } = account;
  const money = (minor: number) => formatMoney(minor, order.currency, locale);
  const back = order.refunds.reduce((sum, r) => sum + r.receivedMinor, 0);
  const credits = order.refunds.filter((r) => r.returnId === null);
  return (
    <section aria-label={t("Products")} className="min-w-0">
      <div className="receipt-slot">
        <div className="receipt">
          <header className="border-b border-dashed border-control/50 pb-4">
            <h2 className="text-lg">{order.retailer.name}</h2>
            <p className="text-sm text-muted">
              {order.orderedOnKnown
                ? t("Ordered on {date}", { date: formatDate(order.orderedOn, locale) })
                : t("Order date not given")}
            </p>
          </header>
          <ul className="grid gap-7 py-4">
            {order.items.map((i) => (
              <li key={i.id}>
                <div className="flex items-start gap-3">
                  <div className="relative shrink-0">
                    <Stage things={[i]} size="thumb" className="w-16" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">{i.name}</p>
                    <p className="text-sm text-muted">
                      {[
                        i.quantity > 1
                          ? i.unitPriceMinor === null
                            ? t("{n} pieces", { n: i.quantity })
                            : t("{n} pieces, {price} each", { n: i.quantity, price: money(i.unitPriceMinor) })
                          : null,
                        names.get(i.categoryId ?? ""),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    {i.openQuantity < i.quantity && (
                      <Tag className="mt-1">
                        {i.refundedQuantity >= i.quantity
                          ? t("Refunded")
                          : i.openQuantity === 0
                            ? t("In a return")
                            : t("{n} of {total} in a return", { n: i.quantity - i.openQuantity, total: i.quantity })}
                      </Tag>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end">
                    {i.unitPriceMinor === null ? (
                      <span className="text-sm text-muted">{t("Price not given")}</span>
                    ) : (
                      <span className="font-medium">{money(i.quantity * i.unitPriceMinor)}</span>
                    )}
                    {order.items.length > 1 && (
                      <span className="-mr-2.5">
                        <PhotoButton item={i} />
                      </span>
                    )}
                  </div>
                </div>
                <Facts facts={itemFacts(i, order, stages, account)} name={i.name} t={t} />
              </li>
            ))}
          </ul>
          <dl className="grid gap-1.5 border-t border-dashed border-control/50 pt-4">
            {order.shippingMinor > 0 && <Row label={t("Shipping")}>{money(order.shippingMinor)}</Row>}
            {order.discountMinor > 0 && <Row label={t("Discount")}>-{money(order.discountMinor)}</Row>}
            <Row label={t("You paid")} strong>
              <span className="text-xl">{money(order.totalMinor)}</span>
            </Row>
            {order.refunds
              .filter((r) => r.returnId !== null && r.receivedMinor > 0)
              .map((r) => (
                <Row key={r.id} label={t("Refund")}>
                  -{money(r.receivedMinor)}
                </Row>
              ))}
            {credits.map((r) => {
              const name = t.known(r.note ?? "Credit from the shop");
              return (
                <Row
                  key={r.id}
                  label={[name, r.receivedOn && formatDay(r.receivedOn, locale, today)].filter(Boolean).join(", ")}
                >
                  <span className="flex items-center gap-1">
                    -{money(r.receivedMinor)} <RemoveCredit id={r.id} name={name} />
                  </span>
                </Row>
              );
            })}
            {back > 0 && (
              <Row label={t("After refunds")} strong>
                {money(Math.max(0, order.totalMinor - back))}
              </Row>
            )}
          </dl>
        </div>
      </div>
      {order.status !== "cancelled" && (
        <div className="mt-2">
          <AddCredit
            variant="quiet"
            orderId={order.id}
            today={today}
            currency={order.currency}
            locale={locale}
            paidMinor={Math.max(0, order.totalMinor - back)}
          />
        </div>
      )}
    </section>
  );
}
