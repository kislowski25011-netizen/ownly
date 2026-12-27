import { getT, titled } from "@/i18n/server";
import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SampleTag, Tag } from "@/components/ui/feedback";
import { Lifeline, LifelineMorph } from "@/components/ui/lifeline";
import { Facts, PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { UploadButton } from "@/features/documents/components/upload";
import { DOCUMENT_LABELS, WARRANTY_LABELS, type DocumentKind, type WarrantyKind } from "@/features/documents/kinds";
import { OrderAnswer } from "@/features/orders/components/answer";
import {
  AddCredit,
  AddWarranty,
  OrderMenu,
  RemoveCredit,
  RemoveWarranty,
} from "@/features/orders/components/order-actions";
import { PolicySource } from "@/features/orders/components/policy-source";
import { LegalRights } from "@/features/orders/components/rights";
import { ShopDialog } from "@/features/orders/components/shop-dialog";
import { answerFor } from "@/features/orders/answer";
import { buildLifeline } from "@/features/orders/lifeline";
import { getOrder, listCategories } from "@/features/orders/queries";
import { RETURN_LABELS } from "@/features/returns/lifecycle";
import { openAmount } from "@/features/returns/refund";
import { hasTwoYearRights } from "@/features/returns/rights";
import { arrivalDay } from "@/features/tracking/arrival";
import { carrierName } from "@/features/tracking/carriers";
import { AddParcel, Parcel } from "@/features/tracking/components/parcel";
import { toParcelView } from "@/features/tracking/view";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Order");

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const t = await getT();
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const account = await getAccount();
  const [order, categories] = await Promise.all([getOrder(account, id), listCategories(account)]);
  if (!order) notFound();

  const money = (minor: number) => formatMoney(minor, order.currency, account.locale);
  const day = (d: string) => formatDate(d, account.locale);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const w = order.returnWindow;
  const start = order.deliveredOn ?? order.orderedOn;
  const back = order.refunds.reduce((sum, r) => sum + r.receivedMinor, 0);
  const credits = order.refunds.filter((r) => r.returnId === null);
  // The day came from the carrier when its own report of the last parcel names the same day.
  const carrier =
    order.deliveredOn &&
    order.shipments.length > 0 &&
    order.shipments.every((s) => s.statusSource === "carrier") &&
    arrivalDay(
      order.shipments.flatMap((s) => s.events),
      account.timezone,
    ) === order.deliveredOn
      ? order.shipments[0]!.carrier
      : null;
  const link = "underline decoration-line underline-offset-4 hover:decoration-current";

  return (
    <>
      <PageHeader
        title={order.title}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {[
              order.retailer.name,
              money(order.totalMinor),
              order.orderedOnKnown ? t("ordered on {date}", { date: day(order.orderedOn) }) : t("order date not given"),
            ].join(", ")}
            {order.isSample && <SampleTag />}
          </span>
        }
        menu={<OrderMenu id={order.id} title={order.title} />}
      />
      <OrderAnswer order={order} account={account} />
      <div className="mb-10 border-y py-6">
        <LifelineMorph orderId={order.id} size="large">
          <Lifeline label={t("Timeline of this purchase")} stages={buildLifeline(order, account)} />
        </LifelineMorph>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          <Section title={t("Products")}>
            <Panel>
              <ul className="divide-y">
                {order.items.map((i) => (
                  <li key={i.id} className="flex items-baseline justify-between gap-4 px-4 py-3 sm:px-5">
                    <span className="min-w-0">
                      <span className="break-words">{i.name}</span>
                      <span className="block text-sm text-muted">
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
                      </span>
                      {i.openQuantity < i.quantity && (
                        <Tag className="mt-1">
                          {i.refundedQuantity >= i.quantity
                            ? t("Refunded")
                            : i.openQuantity === 0
                              ? t("In a return")
                              : t("{n} of {total} in a return", { n: i.quantity - i.openQuantity, total: i.quantity })}
                        </Tag>
                      )}
                    </span>
                    {i.unitPriceMinor === null ? (
                      <span className="text-sm text-muted">{t("Price not given")}</span>
                    ) : (
                      <span>{money(i.quantity * i.unitPriceMinor)}</span>
                    )}
                  </li>
                ))}
              </ul>
              <dl className="grid gap-1 border-t px-4 py-3 text-sm sm:px-5">
                {order.shippingMinor > 0 && (
                  <div className="flex justify-between text-muted">
                    <dt>{t("Shipping")}</dt>
                    <dd>{money(order.shippingMinor)}</dd>
                  </div>
                )}
                {order.discountMinor > 0 && (
                  <div className="flex justify-between text-muted">
                    <dt>{t("Discount")}</dt>
                    <dd>-{money(order.discountMinor)}</dd>
                  </div>
                )}
                <div className="flex justify-between text-base font-medium">
                  <dt>{t("You paid")}</dt>
                  <dd>{money(order.totalMinor)}</dd>
                </div>
                {order.refunds
                  .filter((r) => r.returnId !== null && r.receivedMinor > 0)
                  .map((r) => (
                    <div key={r.id} className="flex justify-between text-muted">
                      <dt>{t("Refund")}</dt>
                      <dd>-{money(r.receivedMinor)}</dd>
                    </div>
                  ))}
                {credits.map((r) => {
                  const name = t.known(r.note ?? "Credit from the shop");
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-3 text-muted">
                      <dt>
                        {name}
                        {r.receivedOn && `, ${day(r.receivedOn)}`}
                      </dt>
                      <dd className="flex items-center gap-1">
                        -{money(r.receivedMinor)} <RemoveCredit id={r.id} name={name} />
                      </dd>
                    </div>
                  );
                })}
                {back > 0 && (
                  <div className="flex justify-between font-medium">
                    <dt>{t("After refunds")}</dt>
                    <dd>{money(Math.max(0, order.totalMinor - back))}</dd>
                  </div>
                )}
              </dl>
              {order.status !== "cancelled" && (
                <div className="border-t px-2 py-1.5 sm:px-3">
                  <AddCredit
                    variant="quiet"
                    orderId={order.id}
                    today={account.today}
                    currency={order.currency}
                    locale={account.locale}
                    paidMinor={Math.max(0, order.totalMinor - back)}
                  />
                </div>
              )}
            </Panel>
          </Section>

          <Section title={t("Delivery")} action={order.status !== "cancelled" && <AddParcel orderId={order.id} />}>
            {order.shipments.length ? (
              <Panel>
                <ul className="divide-y">
                  {order.shipments.map((s) => (
                    <li key={s.id} className="p-4 sm:px-5">
                      <Parcel parcel={toParcelView(s, order, account)} />
                    </li>
                  ))}
                </ul>
              </Panel>
            ) : (
              <p className="text-muted">{t("No tracking number saved.")}</p>
            )}
          </Section>

          {order.returns.length > 0 && (
            <Section title={t("Returns")}>
              <Panel className="overflow-hidden">
                <ul className="divide-y">
                  {order.returns.map((r) => {
                    const refund = order.refunds.find((x) => x.returnId === r.id);
                    return (
                      <li key={r.id}>
                        <Link
                          href={`/returns/${r.id}`}
                          className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
                        >
                          <span className="min-w-0">
                            {t(RETURN_LABELS[r.status])}
                            <span className="block text-sm break-words text-muted">
                              {r.items
                                .map((i) => {
                                  const name = order.items.find((x) => x.id === i.orderItemId)?.name ?? "";
                                  return i.quantity > 1 ? `${i.quantity} x ${name}` : name;
                                })
                                .join(", ")}
                            </span>
                          </span>
                          {refund && refund.status !== "rejected" && (
                            <span className="text-right font-medium">
                              {money(refund.status === "received" ? refund.receivedMinor : refund.expectedMinor)}
                              {refund.receivedMinor > 0 && openAmount(refund) > 0 && (
                                <span className="block text-sm font-normal text-warning">
                                  {t("{amount} still missing", { amount: money(openAmount(refund)) })}
                                </span>
                              )}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            </Section>
          )}

          <Section
            title={t("If something breaks")}
            action={
              order.status !== "cancelled" && (
                <AddWarranty
                  orderId={order.id}
                  items={order.items}
                  start={start}
                  twoYears={hasTwoYearRights(account.country)}
                />
              )
            }
          >
            <LegalRights order={order} account={account} />
            {order.warranties.length ? (
              <Panel className={order.rights ? "mt-5" : undefined}>
                <ul className="divide-y">
                  {order.warranties.map((x) => {
                    const label = WARRANTY_LABELS[x.kind as WarrantyKind];
                    return (
                      <li key={x.id} className="flex items-start justify-between gap-4 py-3 pr-2 pl-4 sm:pl-5">
                        <div className="min-w-0">
                          <p className="font-medium">
                            {t(label.name)}
                            {x.provider && `, ${x.provider}`}
                          </p>
                          <p className="text-sm">
                            {x.endsOn < account.today
                              ? t("Ended {date}", { date: day(x.endsOn) })
                              : t("Until {date}", { date: day(x.endsOn) })}
                            {x.itemId &&
                              order.items.length > 1 &&
                              `, ${order.items.find((i) => i.id === x.itemId)?.name}`}
                          </p>
                          <p className="mt-1 text-xs text-muted">{t(label.help)}</p>
                        </div>
                        <RemoveWarranty id={x.id} name={t(label.name)} />
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            ) : (
              <p className="mt-3 max-w-prose text-sm text-muted first:mt-0">{t("No guarantee added yet.")}</p>
            )}
          </Section>
        </div>

        <aside aria-label={t("Details")} className="grid min-w-0 content-start gap-10 md:grid-cols-2 lg:grid-cols-1">
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Documents")}</h2>
            {order.documents.length > 0 && (
              <ul className="mb-3 grid gap-1">
                {order.documents.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/documents/${d.id}`}
                      className="-mx-2 flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-sunken"
                    >
                      <FileText aria-hidden className="size-4 shrink-0 text-muted" />
                      <span className="min-w-0">
                        <span className="block truncate">{d.title}</span>
                        <span className="block text-xs text-muted">{t(DOCUMENT_LABELS[d.kind as DocumentKind])}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <UploadButton
              orderId={order.id}
              label={order.documents.length ? t("Upload another") : t("Upload invoice")}
              small
            />
          </section>
          <section>
            <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
              <h2 className="text-lg">{t("Return window")}</h2>
              {!order.isSample && <ShopDialog key={order.retailer.id} shop={order.retailer} />}
            </div>
            {w.deadline ? (
              <p className="font-medium">
                {w.state === "passed"
                  ? t("Ended {date}", { date: day(w.deadline) })
                  : t("Until {date}", { date: day(w.deadline) })}
                {w.estimated && <span className="font-normal text-muted"> {t("(estimated)")}</span>}
              </p>
            ) : (
              <p className="font-medium">
                {w.state === "none" ? t("Not needed") : w.state === "waiting" ? t("Not started") : t("Not known")}
              </p>
            )}
            {!["can_return", "unknown_period", "ask_seller"].includes(answerFor(order, account).situation) && (
              <>
                <p className="mt-1 text-sm text-muted">{w.explanation}</p>
                {w.estimated && w.basis === "retailer" && !order.retailer.own && (
                  <PolicySource retailer={order.retailer} account={account} />
                )}
              </>
            )}
          </section>
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Details")}</h2>
            <Facts
              items={[
                [t("Order no."), order.orderNumber ?? t("Not saved")],
                [t("Ordered"), order.orderedOnKnown ? day(order.orderedOn) : t("Date not given")],
                ...(order.deliveredOn
                  ? [
                      [
                        t("Delivered"),
                        carrier
                          ? t("{date}, according to {carrier}", {
                              date: day(order.deliveredOn),
                              carrier: t.known(carrierName(carrier)),
                            })
                          : day(order.deliveredOn),
                      ] as [string, string],
                    ]
                  : []),
              ]}
            />
            {order.retailer.website && !order.isSample && (
              <p className="mt-3 text-sm">
                <a
                  href={`https://${order.retailer.website}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={`inline-flex items-center gap-1.5 ${link}`}
                >
                  {order.retailer.website}
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </p>
            )}
          </section>
          {order.notes && (
            <section>
              <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Notes")}</h2>
              <p className="text-sm break-words whitespace-pre-wrap">{order.notes}</p>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
