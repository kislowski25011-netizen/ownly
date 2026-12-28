import { getT, titled } from "@/i18n/server";
import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SampleTag } from "@/components/ui/feedback";
import { Lifeline, LifelineMorph } from "@/components/ui/lifeline";
import { rowStyle, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { UploadButton } from "@/features/documents/components/upload";
import { DOCUMENT_LABELS, WARRANTY_LABELS, type DocumentKind, type WarrantyKind } from "@/features/documents/kinds";
import { AtAGlance } from "@/features/orders/components/at-a-glance";
import { CopyNumber } from "@/features/orders/components/copy-number";
import { PhotoButton } from "@/features/orders/components/photo-button";
import { Receipt } from "@/features/orders/components/receipt";
import { ShopPhotos } from "@/features/orders/components/shop-photos";
import { ObjectMorph, Stage } from "@/features/orders/components/stage";
import { orderGlance } from "@/features/orders/glance";
import { OrderAnswer } from "@/features/orders/components/answer";
import { AddWarranty, OrderMenu, RemoveWarranty } from "@/features/orders/components/order-actions";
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
import { formatDateTime, formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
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
  const day = (d: string) => formatDay(d, account.locale, account.today);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const w = order.returnWindow;
  const start = order.deliveredOn ?? order.orderedOn;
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
  const stages = buildLifeline(order, account);
  const link = "underline decoration-line underline-offset-4 hover:decoration-current";

  return (
    <>
      <ShopPhotos items={order.items.filter((i) => i.photoWaiting).map((i) => i.id)} />
      <div className="mb-10 grid gap-x-12 gap-y-6 lg:mb-14 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0">
          <ObjectMorph orderId={order.id} size="large">
            <Stage things={order.items} size="large" />
          </ObjectMorph>
          {order.items.length === 1 ? (
            <div className="mt-3 flex min-h-9 items-center justify-between gap-4 text-sm text-muted">
              <span>{order.items[0]!.samplePhoto ? t("Sample photo") : order.items[0]!.photo && t("Your photo")}</span>
              <PhotoButton item={order.items[0]!} label={order.items[0]!.photo ? "Change photo" : "Add photo"} />
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              {t("{n} products", { n: order.items.length })}. {t("You can add photos beside each product below.")}
            </p>
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-4">
            <p className="flex min-h-10 flex-wrap items-center gap-2 text-muted">
              {order.retailer.name}
              {order.isSample && <SampleTag />}
            </p>
            <OrderMenu id={order.id} title={order.title} />
          </div>
          <h1 className="text-2xl break-words lg:text-[2rem] lg:leading-[2.375rem]">{order.title}</h1>
          <p className="mt-2 text-xl font-semibold">{money(order.totalMinor)}</p>
          <dl className="mt-4 mb-7 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-6 text-sm [&>dd]:min-h-7 [&>dd]:content-center [&>dt]:text-muted">
            <dt>{t("Order no.")}</dt>
            <dd>
              {order.orderNumber ? (
                <CopyNumber number={order.orderNumber} />
              ) : (
                <Link href={`/orders/${order.id}/edit`} className={link}>
                  {t("Add order number")}
                </Link>
              )}
            </dd>
            <dt>{t("Ordered")}</dt>
            <dd>{order.orderedOnKnown ? day(order.orderedOn) : t("Date not given")}</dd>
            {order.deliveredOn && (
              <>
                <dt>{t("Delivered")}</dt>
                <dd>
                  {carrier
                    ? t("{date}, according to {carrier}", {
                        date: day(order.deliveredOn),
                        carrier: t.known(carrierName(carrier)),
                      })
                    : day(order.deliveredOn)}
                </dd>
              </>
            )}
            <dt>{t("Last change")}</dt>
            <dd>{formatDateTime(order.updatedAt, account.timezone, account.locale)}</dd>
          </dl>
          <OrderAnswer order={order} account={account} />
        </div>
      </div>

      <AtAGlance items={orderGlance(order, stages, account)} orderId={order.id} />

      <div className="mb-10 sm:mb-12">
        <LifelineMorph orderId={order.id} size="large">
          <Lifeline label={t("Timeline of this purchase")} stages={stages} />
        </LifelineMorph>
      </div>

      <div className="grid gap-10 lg:grid-cols-[23rem_minmax(0,1fr)] lg:gap-16">
        <Receipt order={order} names={names} stages={stages} account={account} />
        <div className="grid min-w-0 content-start gap-10">
          <Section
            id="delivery"
            title={t("Delivery")}
            action={order.status !== "cancelled" && <AddParcel orderId={order.id} />}
          >
            {order.shipments.length ? (
              <ul className="divide-y">
                {order.shipments.map((s) => (
                  <li key={s.id} className="@container py-4 first:pt-0">
                    <Parcel parcel={toParcelView(s, order, account)} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted">{t("No tracking number saved.")}</p>
            )}
          </Section>

          {order.returns.length > 0 && (
            <Section title={t("Returns")}>
              <ul className="divide-y">
                {order.returns.map((r) => {
                  const refund = order.refunds.find((x) => x.returnId === r.id);
                  return (
                    <li key={r.id}>
                      <Link
                        href={`/returns/${r.id}`}
                        className={cn(rowStyle, "flex items-center justify-between gap-4 py-3")}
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
              <ul className={cn("divide-y", order.rights && "mt-4 border-t")}>
                {order.warranties.map((x) => {
                  const label = WARRANTY_LABELS[x.kind as WarrantyKind];
                  return (
                    <li key={x.id} className="flex items-start justify-between gap-4 py-3">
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
            ) : (
              <p className="mt-3 max-w-prose text-sm text-muted first:mt-0">{t("No guarantee added yet.")}</p>
            )}
          </Section>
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
          <section id="return-window" className="scroll-mt-6">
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
          {order.retailer.website && !order.isSample && (
            <p className="text-sm">
              <a
                href={`https://${order.retailer.website}`}
                target="_blank"
                rel="noreferrer noopener"
                className={`inline-flex min-h-6 items-center gap-1.5 ${link}`}
              >
                {order.retailer.website}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </p>
          )}
          {order.notes && (
            <section>
              <h2 className="mb-3 flex min-h-9 items-center text-lg">{t("Notes")}</h2>
              <p className="text-sm break-words whitespace-pre-wrap">{order.notes}</p>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
