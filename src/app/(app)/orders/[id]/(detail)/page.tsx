import { getT, titled } from "@/i18n/server";
import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { SampleTag, Status } from "@/components/ui/feedback";
import { Lifeline, LifelineMorph } from "@/components/ui/lifeline";
import { Facts, PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { UploadButton } from "@/features/documents/components/upload";
import { DOCUMENT_LABELS, WARRANTY_LABELS, type DocumentKind, type WarrantyKind } from "@/features/documents/kinds";
import { AddWarranty, MarkDelivered, OrderMenu, RemoveWarranty } from "@/features/orders/components/order-actions";
import { ShopDialog } from "@/features/orders/components/shop-dialog";
import { buildLifeline, orderHeadline } from "@/features/orders/lifeline";
import { getOrder, listCategories } from "@/features/orders/queries";
import { ORDER_LABELS } from "@/features/orders/status";
import { RETURN_LABELS } from "@/features/returns/lifecycle";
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
  const open = order.status === "ordered" || order.status === "shipped";
  const activeReturn = order.returns.find((r) => !["closed", "rejected", "refunded"].includes(r.status));
  const canReturn = order.status === "delivered" && !activeReturn && w.state !== "passed";
  const start = order.deliveredOn ?? order.orderedOn;

  return (
    <>
      <PageHeader
        above={
          <div className="mb-1 flex items-center gap-2">
            <Status {...orderHeadline(order, account)}>{orderHeadline(order, account).text}</Status>
            {order.isSample && <SampleTag />}
          </div>
        }
        title={order.title}
        description={`${order.retailer.name}, ${money(order.totalMinor)}`}
        actions={
          <>
            {open && <MarkDelivered id={order.id} orderedOn={order.orderedOn} today={account.today} />}
            {canReturn && (
              <Button asChild>
                <Link href={`/orders/${order.id}/return`}>{t("Return something")}</Link>
              </Button>
            )}
            <OrderMenu id={order.id} title={order.title} />
          </>
        }
      />

      <Panel className="mb-10 p-5 sm:p-7">
        <LifelineMorph orderId={order.id} size="large">
          <Lifeline label={t("Timeline of this purchase")} stages={buildLifeline(order, account)} />
        </LifelineMorph>
      </Panel>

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
                            ? t("{n} pieces, {price} each", { n: i.quantity, price: money(i.unitPriceMinor) })
                            : null,
                          names.get(i.categoryId ?? ""),
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </span>
                    <span>{money(i.quantity * i.unitPriceMinor)}</span>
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
              </dl>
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
                          <span>{t(RETURN_LABELS[r.status])}</span>
                          {refund && (
                            <span className="font-medium">
                              {money(refund.status === "received" ? refund.receivedMinor : refund.expectedMinor)}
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

          <Section title={t("Warranty")} action={<AddWarranty orderId={order.id} items={order.items} start={start} />}>
            {order.warranties.length ? (
              <Panel>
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
              <p className="max-w-prose text-muted">
                {t(
                  "Nothing saved. Legal rights against the shop and a guarantee from the maker are different things, so you can save both.",
                )}
              </p>
            )}
          </Section>
        </div>

        <aside aria-label={t("Details")} className="grid min-w-0 content-start gap-10 md:grid-cols-2 lg:grid-cols-1">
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
            <p className="mt-1 text-sm text-muted">{w.explanation}</p>
            {w.basis === "retailer" && !order.retailer.own && !order.retailer.checkedOn && (
              <p className="mt-1 text-sm text-muted">
                {t("Source: {source}. Not confirmed with the shop.", {
                  source: t.known(order.retailer.policySource ?? ""),
                })}
              </p>
            )}
            {w.estimated && w.state !== "passed" && (
              <p className="mt-2 text-sm">
                <Link
                  href={`/orders/${order.id}/edit`}
                  className="underline decoration-line underline-offset-4 hover:decoration-current"
                >
                  {t("Enter the shop's date")}
                </Link>
              </p>
            )}
          </section>
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Details")}</h2>
            <Facts
              items={[
                [t("Status"), t(ORDER_LABELS[order.status])],
                [t("Order no."), order.orderNumber ?? t("Not saved")],
                [t("Ordered"), day(order.orderedOn)],
                ...(order.deliveredOn ? [[t("Delivered"), day(order.deliveredOn)] as [string, string]] : []),
              ]}
            />
            {order.retailer.website && !order.isSample && (
              <p className="mt-3 text-sm">
                <a
                  href={`https://${order.retailer.website}`}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 underline decoration-line underline-offset-4 hover:decoration-current"
                >
                  {order.retailer.website}
                  <ExternalLink aria-hidden className="size-3.5" />
                </a>
              </p>
            )}
          </section>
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
              label={order.documents.length ? t("Add another") : t("Add invoice")}
              small
            />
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
