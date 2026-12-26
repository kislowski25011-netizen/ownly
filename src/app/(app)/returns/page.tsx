import { getT, titled } from "@/i18n/server";
import { Undo2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty, SampleTag, Status } from "@/components/ui/feedback";
import { PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderRow } from "@/features/orders/components/order-row";
import { currentOrders } from "@/features/orders/queries";
import { OPEN_RETURN_STATUSES, RETURN_LABELS } from "@/features/returns/lifecycle";
import { listReturns, type ReturnRecord } from "@/features/returns/queries";
import { returnTone } from "@/features/returns/tone";
import { daysBetween } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const generateMetadata = titled("Returns");

export default async function ReturnsPage() {
  const t = await getT();
  const account = await getAccount();
  const [returns, orders] = await Promise.all([listReturns(account), currentOrders(account)]);
  const open = returns.filter((r) => OPEN_RETURN_STATUSES.includes(r.status));
  const past = returns.filter((r) => !OPEN_RETURN_STATUSES.includes(r.status));
  const returnable = orders
    .filter((o) => ["open", "due_soon"].includes(o.returnWindow.state) && o.returns.length === 0)
    .sort((a, b) => a.returnWindow.daysLeft! - b.returnWindow.daysLeft!);
  const pending = open
    .filter((r) => r.refund && r.order.currency === account.currency)
    .reduce((s, r) => s + r.refund!.expectedMinor, 0);

  const row = (r: ReturnRecord) => {
    const waited = r.shippedOn ? daysBetween(r.shippedOn, account.today) : null;
    return (
      <li key={r.id}>
        <Link
          href={`/returns/${r.id}`}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-1 px-4 py-3.5 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
        >
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="truncate font-medium">{r.items.map((i) => i.name).join(", ")}</span>
              {r.order.isSample && <SampleTag />}
            </span>
            <span className="block text-sm text-muted">
              {r.order.retailer}
              {r.shippedOn && `, ${t("sent {date}", { date: formatDay(r.shippedOn, account.locale) })}`}
              {waited !== null &&
                OPEN_RETURN_STATUSES.includes(r.status) &&
                ` (${waited === 0 ? t("today") : t.count(waited, "1 day ago", "{n} days ago")})`}
            </span>
          </span>
          <span className="text-right">
            {r.refund && (
              <span className="block font-medium">
                {formatMoney(
                  r.refund.status === "received" ? r.refund.receivedMinor : r.refund.expectedMinor,
                  r.order.currency,
                  account.locale,
                )}
              </span>
            )}
            <Status tone={returnTone(r.status)}>{t(RETURN_LABELS[r.status])}</Status>
          </span>
        </Link>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        title={t("Returns")}
        description={
          open.length
            ? t.count(
                open.length,
                "{amount} still to come back from 1 open return.",
                "{amount} still to come back from {n} open returns.",
                { amount: formatMoney(pending, account.currency, account.locale) },
              )
            : undefined
        }
      />
      <div className="grid gap-10">
        {returns.length === 0 && returnable.length === 0 ? (
          <Empty
            icon={Undo2}
            title={t("No returns yet")}
            action={
              <Button asChild variant="secondary">
                <Link href="/orders">{t("Go to orders")}</Link>
              </Button>
            }
          >
            {t("When you send something back, start the return from its order. OWNLY AI then watches for the refund.")}
          </Empty>
        ) : (
          <>
            {open.length > 0 && (
              <Section title={t("Open||not finished")}>
                <Panel className="overflow-hidden">
                  <ul className="divide-y">{open.map(row)}</ul>
                </Panel>
              </Section>
            )}
            <Section title={t("Can still go back")}>
              {returnable.length ? (
                <Panel className="overflow-hidden">
                  <ul className="divide-y">
                    {returnable.map((o) => (
                      <OrderRow key={o.id} order={o} account={account} />
                    ))}
                  </ul>
                </Panel>
              ) : (
                <p className="text-muted">{t("No delivered order has an open return window.")}</p>
              )}
            </Section>
            {past.length > 0 && (
              <Section title={t("Finished")}>
                <Panel className="overflow-hidden">
                  <ul className="divide-y">{past.map(row)}</ul>
                </Panel>
              </Section>
            )}
          </>
        )}
      </div>
    </>
  );
}
