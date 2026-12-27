import { getT, titled } from "@/i18n/server";
import { Truck } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, Notice, SampleTag } from "@/components/ui/feedback";
import { PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { ConfirmArrival, MarkDelivered } from "@/features/orders/components/order-actions";
import { currentOrders } from "@/features/orders/queries";
import { allArrived, arrivalDay } from "@/features/tracking/arrival";
import { AddParcel, Parcel } from "@/features/tracking/components/parcel";
import { toParcelView } from "@/features/tracking/view";
import { getTrackingProvider } from "@/features/tracking/provider";
import { formatDate, formatDay } from "@/lib/format";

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
        <div className="mb-6">
          <Notice>{t("There is no live status yet. Check the carrier's page, then set the status here.")}</Notice>
        </div>
      )}
      {open.length === 0 ? (
        <Empty
          icon={Truck}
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
        <ul className="grid grid-cols-1 gap-4">
          {open.map((o) => (
            <li key={o.id}>
              <Panel>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-base">
                      <Link href={`/orders/${o.id}`} className="truncate underline-offset-4 hover:underline">
                        {o.title}
                      </Link>
                      {o.isSample && <SampleTag />}
                    </h2>
                    <p className="text-sm text-muted">
                      {o.retailer.name},{" "}
                      {o.orderedOnKnown
                        ? t("ordered {date}", { date: formatDay(o.orderedOn, account.locale, account.today) })
                        : t("order date not given")}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <AddParcel orderId={o.id} />
                    {!allArrived(o) && (
                      <MarkDelivered
                        id={o.id}
                        orderedOn={o.orderedOn}
                        today={account.today}
                        parcels={o.shipments.length}
                      />
                    )}
                  </div>
                </div>
                {allArrived(o) && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t bg-sunken px-4 py-3.5 sm:px-5">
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
                  <ul className="divide-y border-t">
                    {o.shipments.map((s) => (
                      <li key={s.id} className="p-4 sm:px-5">
                        <Parcel parcel={toParcelView(s, o, account)} />
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </li>
          ))}
        </ul>
      )}
      {arrived.length > 0 && (
        <Section title={t("Delivered recently")} className="mt-10">
          <Panel className="overflow-hidden">
            <ul className="divide-y">
              {arrived.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/orders/${o.id}`}
                    className="flex items-baseline justify-between gap-4 px-4 py-3 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
                  >
                    <span className="min-w-0 truncate">
                      {o.title}
                      <span className="text-muted">, {o.retailer.name}</span>
                    </span>
                    <span className="shrink-0 text-sm text-muted">{formatDate(o.deliveredOn!, account.locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </Section>
      )}
    </>
  );
}
