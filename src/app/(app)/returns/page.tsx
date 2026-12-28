import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, rowStyle } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { Stage as Photo } from "@/features/orders/components/stage";
import { returnEvent, valueOfRest } from "@/features/orders/next-event";
import { currentOrders, getOrders, type Order } from "@/features/orders/queries";
import { eventLabel } from "@/features/overview/horizon";
import { DateSource, ReturnFacts } from "@/features/returns/components/return-facts";
import { ReturnHero } from "@/features/returns/components/return-hero";
import { OPEN_RETURN_STATUSES, RETURN_LABELS } from "@/features/returns/lifecycle";
import { canStillGoBack } from "@/features/returns/pieces";
import { listReturns, type ReturnRecord } from "@/features/returns/queries";
import { DATE_KINDS, readReturn, readWindow, type Reading } from "@/features/returns/reading";
import { openAmount, openRefunds } from "@/features/returns/refund";
import { getT, titled } from "@/i18n/server";
import { formatDay, formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const generateMetadata = titled("Returns");

type Entry = { id: string; order: Order; record: ReturnRecord | null; reading: Reading };

export default async function ReturnsPage({ searchParams }: PageProps<"/returns">) {
  const [{ order: asked }, t, account] = await Promise.all([searchParams, getT(), getAccount()]);
  const { locale, today } = account;
  const [returns, orders] = await Promise.all([listReturns(account), currentOrders(account)]);

  // Cancelled orders and very old ones are not in the list above, but their returns still count.
  const known = new Map(orders.map((o) => [o.id, o]));
  const missing = [...new Set(returns.map((r) => r.order.id))].filter((id) => !known.has(id));
  for (const order of await getOrders(account, missing)) known.set(order.id, order);

  const entryOf = (record: ReturnRecord): Entry[] => {
    const order = known.get(record.order.id);
    return order ? [{ id: record.id, order, record, reading: readReturn(record, order, account) }] : [];
  };
  const isOpen = (r: ReturnRecord) => OPEN_RETURN_STATUSES.includes(r.status);
  const byUrgency = (a: Entry, b: Entry) =>
    a.reading.rank - b.reading.rank || (a.reading.until ?? "9999").localeCompare(b.reading.until ?? "9999");
  const open = returns.filter(isOpen).flatMap(entryOf).sort(byUrgency);
  const past = returns.filter((r) => !isOpen(r)).flatMap(entryOf);
  const returnable = orders
    .filter(canStillGoBack)
    .map((order): Entry => ({ id: order.id, order, record: null, reading: readWindow(order, account) }))
    .sort(byUrgency);

  // The one that was asked for, otherwise what is most urgent, otherwise the last one that was finished.
  const now = returnable.find((e) => e.id === asked) ?? [...open, ...returnable].sort(byUrgency)[0] ?? past[0];
  if (!now)
    return (
      <>
        <PageHeader title={t("Returns")} />
        <Empty
          title={t("No returns yet")}
          action={
            <Button asChild variant="secondary">
              <Link href="/orders">{t("Go to orders")}</Link>
            </Button>
          }
        >
          {t("When you send something back, start the return from its order. OWNLY AI then watches for the refund.")}
        </Empty>
      </>
    );

  const shown = [...open, ...returnable, ...past];
  const mixed = shown.some((e) => !e.order.isSample);
  const amount = (minor: number, { order }: Entry) => (minor > 0 ? formatMoney(minor, order.currency, locale) : null);
  const sums = (list: { currency: string; minor: number }[]) =>
    new Intl.ListFormat(t.language, { type: "conjunction" }).format(
      list.map((x) => formatMoney(x.minor, x.currency, locale)),
    );
  // One amount per currency: francs and euros are never added up, and none is left out.
  const pending = openRefunds(open.map((e) => e.record!));
  const back = new Map<string, number>();
  for (const { record } of past)
    if (record!.refund?.receivedMinor)
      back.set(record!.order.currency, (back.get(record!.order.currency) ?? 0) + record!.refund.receivedMinor);

  const until = ({ order, record, reading }: Entry) => {
    const refund = order.refunds.find((r) => r.returnId === record?.id) ?? null;
    const event = record && returnEvent(record, refund, order, today);
    const text = event
      ? eventLabel(event, account).label
      : reading.until && t("Until {date}", { date: formatNear(reading.until, locale, today) });
    return text && reading.until && reading.estimated ? t("{text}, estimated", { text }) : text;
  };
  const lists: { name: string; note?: string; rows: (Omit<RowProps, "entry"> & { entry: Entry })[] }[] = [
    {
      name: t("Open||not finished"),
      note: pending.length ? t("{amounts} still to come back.", { amounts: sums(pending) }) : undefined,
      rows: open
        .filter((e) => e !== now)
        .map((entry) => ({
          entry,
          href: `/returns/${entry.id}`,
          amount: amount(openAmount(entry.record!.refund), entry),
          status: t(RETURN_LABELS[entry.record!.status]),
          when: until(entry),
        })),
    },
    {
      name: t("Can still go back"),
      rows: returnable
        .filter((e) => e !== now)
        .map((entry) => ({
          entry,
          href: `/returns?order=${entry.id}`,
          amount: amount(valueOfRest(entry.order), entry),
          status: entry.reading.kind && t(DATE_KINDS[entry.reading.kind].name),
          when: until(entry),
        })),
    },
    {
      name: t("Finished"),
      note: back.size
        ? t("{amounts} came back.", { amounts: sums([...back].map(([currency, minor]) => ({ currency, minor }))) })
        : undefined,
      rows: past
        .filter((e) => e !== now)
        .map((entry) => ({
          entry,
          href: `/returns/${entry.id}`,
          amount: amount(entry.record!.refund?.receivedMinor ?? 0, entry),
          status: t(RETURN_LABELS[entry.record!.status]),
          when:
            entry.record!.status === "refunded" && entry.record!.refund?.receivedOn
              ? formatDay(entry.record!.refund.receivedOn, locale, today)
              : null,
        })),
    },
  ].filter((list) => list.rows.length > 0);

  return (
    <div data-desk="" className="min-w-0">
      <ReturnHero
        key={now.id}
        reading={now.reading}
        product={productsOf(now)}
        shop={now.order.retailer.name}
        things={thingsOf(now)}
        noted={shown.some((e) => e.order.isSample)}
        account={account}
      >
        <Button asChild size="lg">
          {now.record ? (
            <Link href={`/returns/${now.id}`}>{t("Open return")}</Link>
          ) : (
            <Link href={`/orders/${now.id}/return`}>{t("Start return")}</Link>
          )}
        </Button>
      </ReturnHero>

      <div className="mx-auto max-w-[70rem] pt-12 lg:px-10 lg:pt-20 lg:pb-20 2xl:max-w-[76rem]">
        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-2">
          <DateSource reading={now.reading} order={now.order} account={account} />
          <ReturnFacts order={now.order} record={now.record} reading={now.reading} account={account} tagged={mixed} />
        </div>
        {lists.map(({ name, note, rows }) => (
          <section key={name} className="mt-16 lg:mt-24">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <h2 className="text-2xl">{name}</h2>
              {note && <p className="text-lg text-muted">{note}</p>}
            </div>
            <ul className="mt-4 divide-y">
              {rows.map(({ entry, ...row }) => (
                <Row key={entry.id} entry={entry} {...row} />
              ))}
            </ul>
          </section>
        ))}
        {returnable.length === 0 && <p className="mt-16 text-muted">{t("No return window is open right now.")}</p>}
        <section className="mt-16 lg:mt-24">
          <h2 className="text-2xl">{t("Four kinds of dates")}</h2>
          <dl className="mt-5 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {(["withdrawal", "retailer", "user", "estimate"] as const).map((kind) => (
              <div key={kind}>
                <dt className="font-medium">{t(DATE_KINDS[kind].name)}</dt>
                <dd className="mt-1 text-muted">{t(DATE_KINDS[kind].meaning)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-muted">{t("This is general information, not legal advice.")}</p>
        </section>
      </div>
    </div>
  );
}

const productsOf = ({ order, record }: Entry) => (record ? record.items.map((i) => i.name).join(", ") : order.title);

/** The products that go back, or can still go back. */
const thingsOf = ({ order, record }: Entry) =>
  order.items.filter((i) => (record ? record.items.some((x) => x.id === i.id) : i.openQuantity > 0));

type RowProps = { entry: Entry; href: string; amount: string | null; status: ReactNode; when: string | null };

function Row({ entry, href, amount, status, when }: RowProps) {
  const { order } = entry;
  return (
    <li>
      <Link
        href={href}
        className={cn(rowStyle, "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 py-3 sm:gap-x-6")}
      >
        <Photo things={thingsOf(entry)} size="thumb" className="w-20 sm:w-24" />
        <span className="min-w-0">
          <span className="block truncate font-medium">{productsOf(entry)}</span>
          <span className="block truncate text-muted">{order.retailer.name}</span>
          <span className="block truncate text-sm text-muted sm:hidden">{when || status}</span>
        </span>
        <span className="text-right">
          <span className="block font-medium tabular-nums">{amount}</span>
          <span className="block text-muted max-sm:hidden">{when || status}</span>
          {when && <span className="block text-sm text-muted max-sm:hidden">{status}</span>}
        </span>
      </Link>
    </li>
  );
}
