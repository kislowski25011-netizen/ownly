import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { getAccount, type Account } from "@/features/account/context";
import { currentOrders, type Order } from "@/features/orders/queries";
import { STOPS } from "@/features/street/motion";
import { Deliveries, type DeliveryCard } from "@/features/tracking/components/deliveries";
import { DeliveryPanel } from "@/features/tracking/components/delivery-panel";
import { readDelivery, type DeliveryFacts } from "@/features/tracking/delivery";
import { getT, titled } from "@/i18n/server";
import { formatDay, formatNear } from "@/lib/format";

export const generateMetadata = titled("Deliveries");

/** So many finished ones stay on the page. All others are with the orders. */
const DONE = 12;

export default async function TrackingPage() {
  const t = await getT();
  const account = await getAccount();
  const orders = await currentOrders(account);
  const all = orders.flatMap((order) =>
    (order.shipments.length ? order.shipments : [null]).map((shipment) => ({
      id: shipment?.id ?? order.id,
      order,
      shipment,
      facts: readDelivery({ ...order, shipment }, account),
    })),
  );
  const isOpen = ({ order }: { order: Order }) => order.status === "ordered" || order.status === "shipped";
  const open = all
    .filter(isOpen)
    .sort((a, b) => (a.facts.date.day ?? "9999").localeCompare(b.facts.date.day ?? "9999"));
  const done = all
    .filter((d) => d.order.status === "delivered" && d.facts.date.day)
    .sort((a, b) => b.facts.date.day!.localeCompare(a.facts.date.day!));
  const shown = [...open, ...done.slice(0, DONE)];
  const waiting = new Set(open.map((d) => d.order.id)).size;

  const mixed = shown.some((d) => !d.order.isSample);

  if (shown.length === 0)
    return (
      <>
        <PageHeader title={t("Deliveries")} />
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
      </>
    );

  return (
    <>
      <PageHeader
        title={
          waiting
            ? t.count(waiting, "1 order has not arrived yet.", "{n} orders have not arrived yet.")
            : t("Everything has arrived.")
        }
      />
      <Deliveries
        cards={shown.map(({ id, order, shipment, facts }) => ({
          id,
          title: order.title,
          when: whenText(facts, account),
          stage: facts.stage,
          things: order.items,
          stations: stationsOf(facts, account),
          panel: <DeliveryPanel order={order} shipment={shipment} facts={facts} account={account} tagged={mixed} />,
        }))}
      />
      {done.length > DONE && (
        <p className="mt-10">
          <Link href="/orders" className="underline underline-offset-4">
            {t("All orders")}
          </Link>
        </p>
      )}
    </>
  );
}

function whenText({ stage, date }: DeliveryFacts, { t, locale, today }: Account) {
  if (stage === "ready_for_pickup") return t("Ready for pickup");
  if (stage === "problem") return t("Problem");
  if (!date.day) return stage === "delivered" ? t("Arrived") : t("No date yet");
  return date.kind === "confirmed"
    ? t("Arrived {date}", { date: formatDay(date.day, locale, today) })
    : t("{date}, estimated", { date: formatNear(date.day, locale, today) });
}

/** The stations of the street with the days that are really known. */
function stationsOf({ stage, date, reached }: DeliveryFacts, { t, locale, today }: Account): DeliveryCard["stations"] {
  const order = ["ordered", "announced", "in_transit", "out_for_delivery", "delivered", "ready_for_pickup"];
  const at = order.indexOf(stage === "problem" ? "in_transit" : stage);
  const day = (known: string | null) => known && formatDay(known, locale, today);
  const pickup = stage === "ready_for_pickup";
  return [
    { x: STOPS.warehouse, name: t("Ordered"), note: day(reached.ordered), reached: true },
    { x: STOPS.road, name: t("On the way"), note: day(reached.in_transit), reached: at >= 2 },
    { x: STOPS.town, name: t("Out for delivery"), note: day(reached.out_for_delivery), reached: at >= 3 },
    ...(pickup
      ? [{ x: STOPS.shop, name: t("Ready for pickup"), note: day(reached.ready_for_pickup), reached: true }]
      : [
          {
            x: STOPS.home,
            name: stage === "delivered" ? t("Arrived") : t("At your door"),
            note:
              date.day &&
              (date.kind === "confirmed"
                ? day(date.day)
                : t("{date}, estimated", { date: formatNear(date.day, locale, today) })),
            reached: stage === "delivered",
          },
        ]),
  ];
}
