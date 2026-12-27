import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, rowStyle, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { ConfirmArrival, MarkDelivered } from "@/features/orders/components/order-actions";
import { currentOrders } from "@/features/orders/queries";
import { SampleNote } from "@/features/samples/note";
import { allArrived, arrivalDay } from "@/features/tracking/arrival";
import { AddParcel, Parcel } from "@/features/tracking/components/parcel";
import { toParcelView } from "@/features/tracking/view";
import { getTrackingProvider } from "@/features/tracking/provider";
import { formatDay } from "@/lib/format";
import { cn } from "@/lib/utils";

export const generateMetadata = titled("Deliveries");

export default async function TrackingPage() {
  const t = await getT();
  const account = await getAccount();
  const orders = await currentOrders(account);
  const open = orders.filter((o) => o.status === "ordered" || o.status === "shipped");
  const arrivedOn = (o: (typeof orders)[number]) => {
    const reported = arrivalDay(
      o.shipments.flatMap((s) => s.events),
      account.timezone,
    );
    return reported && reported <= account.today && reported >= o.orderedOn ? reported : account.today;
  };
  const expected = (o: (typeof orders)[number]) =>
    o.shipments
      .map((s) => s.estimatedOn)
      .filter(Boolean)
      .sort()[0] ?? "9999";
  open.sort((a, b) => expected(a).localeCompare(expected(b)));
  const arrived = orders
    .filter((o) => o.status === "delivered" && o.deliveredOn)
    .sort((a, b) => b.deliveredOn!.localeCompare(a.deliveredOn!))
    .slice(0, 6);

  return (
    <>
      <PageHeader
        title={t("Deliveries")}
        description={
          open.length
            ? t.count(open.length, "1 order has not arrived yet.", "{n} orders have not arrived yet.")
            : undefined
        }
      />
      {!getTrackingProvider("dhl") && open.length > 0 && (
        <p className="-mt-4 mb-6 max-w-prose text-sm text-muted sm:-mt-6 sm:mb-8">
          {t("There is no live status yet. Check the carrier's page, then set the status here.")}
        </p>
      )}
      {open.length === 0 ? (
        <Empty
          title={t("Nothing is on its way")}
          action={
            <Button asChild>
              <Link href="/orders/new">{t("Add order")}</Link>
            </Button>
          }
        >
          {t("Orders that are placed or shipped show up here until you mark them as delivered.")}
        </Empty>
      ) : (
        <ul className="divide-y border-y">
          {open.map((o) => (
            <li key={o.id} className="py-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-base">
                    <Link href={`/orders/${o.id}`} className="truncate underline-offset-4 hover:underline">
                      {o.title}
                    </Link>
                  </h2>
                  <p className="text-sm text-muted">
                    {o.retailer.name},{" "}
                    {o.orderedOnKnown
                      ? t("ordered {date}", { date: formatDay(o.orderedOn, account.locale, account.today) })
                      : t("order date not given")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 max-sm:w-full sm:flex-row-reverse max-sm:[&>*]:grow">
                  {!allArrived(o) && (
                    <MarkDelivered
                      id={o.id}
                      orderedOn={o.orderedOn}
                      today={account.today}
                      parcels={o.shipments.length}
                      variant="secondary"
                    />
                  )}
                  <AddParcel orderId={o.id} quiet />
                </div>
              </div>
              {allArrived(o) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-4">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-medium">{t("Has everything arrived?")}</p>
                    <p className="text-sm text-muted">{t("The return window starts with the last item.")}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <ConfirmArrival
                      id={o.id}
                      orderedOn={o.orderedOn}
                      today={account.today}
                      parcels={o.shipments.length}
                      day={arrivedOn(o)}
                      dayText={formatDay(arrivedOn(o), account.locale, account.today)}
                    />
                  </div>
                </div>
              )}
              {o.shipments.length > 0 && (
                <ul className="mt-4 grid gap-4">
                  {o.shipments.map((s) => (
                    <li key={s.id}>
                      <Parcel parcel={toParcelView(s, o, account)} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {arrived.length > 0 && (
        <Section title={t("Delivered recently")} className="mt-10">
          <ul className="divide-y">
            {arrived.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/orders/${o.id}`}
                  className={cn(rowStyle, "flex items-baseline justify-between gap-4 py-3")}
                >
                  <span className="min-w-0 truncate">
                    {o.title}
                    <span className="text-muted">, {o.retailer.name}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted">
                    {formatDay(o.deliveredOn!, account.locale, account.today)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {[...open, ...arrived].some((o) => o.isSample) && <SampleNote t={t} />}
    </>
  );
}
