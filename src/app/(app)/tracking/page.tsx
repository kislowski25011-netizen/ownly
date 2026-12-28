import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, rowStyle } from "@/components/ui/page";
import { getAccount, type Account } from "@/features/account/context";
import { currentOrders, type Order } from "@/features/orders/queries";
import { Stage as Photo } from "@/features/orders/components/stage";
import { DeliveryPanel, headline } from "@/features/tracking/components/delivery-panel";
import { readDelivery, SCENES, type DeliveryFacts } from "@/features/tracking/delivery";
import { Hero, type WayStop } from "@/features/way/components/hero";
import { Scene } from "@/features/way/components/scene";
import { getT, titled } from "@/i18n/server";
import { formatDay, formatNear } from "@/lib/format";
import { cn } from "@/lib/utils";

export const generateMetadata = titled("Deliveries");

/** So many finished ones stay on the page. All others are with the orders. */
const DONE = 12;

export default async function TrackingPage({ searchParams }: PageProps<"/tracking">) {
  const [{ parcel }, t, account] = await Promise.all([searchParams, getT(), getAccount()]);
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

  // The one that was asked for, otherwise the one that comes next, otherwise the last one that came.
  const now = shown.find((d) => d.id === parcel) ?? shown[0]!;
  const scene = SCENES[now.facts.stage];
  const lists = [
    { name: t("Also on the way"), rows: open.filter((d) => d !== now) },
    { name: t("Already here"), rows: done.slice(0, DONE).filter((d) => d !== now) },
  ].filter((list) => list.rows.length > 0);

  return (
    <div data-desk="" className="min-w-0">
      <div className="-mx-4 -mt-4 sm:-mx-6 lg:m-0">
        <Hero
          key={now.id}
          picture={<Scene of={scene} className="max-lg:bottom-24 lg:rounded-xl" />}
          kind={scene === "lorry" || scene === "van" ? "road" : "photo"}
          situation={now.facts.stage}
          title={headline(now.facts, account)}
          stops={wayOf(now.facts, account)}
          label={t("Way of the parcel")}
          noted={shown.some((d) => d.order.isSample)}
        >
          <p className="mt-4 max-w-[34rem] text-lg text-pretty sm:text-xl">
            <span className="line-clamp-2 font-medium">{now.order.title}</span>
            <span className="text-muted">{now.order.retailer.name}</span>
          </p>
        </Hero>
      </div>

      <div className="mx-auto max-w-[70rem] pt-12 lg:px-10 lg:pt-20 lg:pb-20 2xl:max-w-[76rem]">
        <DeliveryPanel
          key={now.id}
          order={now.order}
          shipment={now.shipment}
          facts={now.facts}
          account={account}
          tagged={mixed}
        />
        {lists.map(({ name, rows }) => (
          <section key={name} className="mt-16 lg:mt-24">
            <h2 className="text-2xl">{name}</h2>
            <ul className="mt-5 grid gap-x-10 gap-y-2 sm:grid-cols-2">
              {rows.map(({ id, order, facts }) => (
                <li key={id} className="min-w-0">
                  <Link href={`/tracking?parcel=${id}`} className={cn(rowStyle, "flex items-center gap-4 py-2.5")}>
                    <Photo things={order.items} size="thumb" className="w-24 shrink-0" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{order.title}</span>
                      <span className="block truncate text-muted">{whenText(facts, account)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {done.length > DONE && (
          <p className="mt-10">
            <Link href="/orders" className="underline underline-offset-4">
              {t("All orders")}
            </Link>
          </p>
        )}
        <p className="mt-12 text-sm text-muted">{t("The photo shows the saved status, not a live position.")}</p>
      </div>
    </div>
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

/** The stations with the days that are really known. */
function wayOf({ stage, date, reached }: DeliveryFacts, { t, locale, today }: Account): WayStop[] {
  const order = ["ordered", "announced", "in_transit", "out_for_delivery", "delivered", "ready_for_pickup"];
  const at = order.indexOf(stage === "problem" ? "in_transit" : stage);
  const day = (known: string | null) => known && formatDay(known, locale, today);
  const pickup = stage === "ready_for_pickup";
  return [
    { name: t("Ordered"), note: day(reached.ordered), reached: true },
    { name: t("On the way"), note: day(reached.in_transit), reached: at >= 2 },
    { name: t("Out for delivery"), note: day(reached.out_for_delivery), reached: at >= 3 },
    ...(pickup
      ? [{ name: t("Ready for pickup"), note: day(reached.ready_for_pickup), reached: true }]
      : [
          {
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
