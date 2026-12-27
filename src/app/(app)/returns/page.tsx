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
import { canStillGoBack } from "@/features/returns/pieces";
import { listReturns, type ReturnRecord } from "@/features/returns/queries";
import { moneyState, openAmount, openRefunds } from "@/features/returns/refund";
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
    .filter(canStillGoBack)
    .sort((a, b) => a.returnWindow.daysLeft! - b.returnWindow.daysLeft!);
  // One amount per currency: francs and euros are never added up, and none is left out.
  const pending = openRefunds(open).map((x) => formatMoney(x.minor, x.currency, account.locale));

  const row = (r: ReturnRecord) => {
    const waited = r.shippedOn ? daysBetween(r.shippedOn, account.today) : null;
    const isShort = r.refund !== null && r.refund.receivedMinor > 0 && openAmount(r.refund) > 0;
    const ask = ["late", "short"].includes(moneyState(r, account.today));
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
              {r.shippedOn && `, ${t("sent {date}", { date: formatDay(r.shippedOn, account.locale, account.today) })}`}
              {waited !== null &&
                OPEN_RETURN_STATUSES.includes(r.status) &&
                ` (${waited === 0 ? t("today") : t.count(waited, "1 day ago", "{n} days ago")})`}
            </span>
          </span>
          <span className="text-right">
            {r.refund && r.refund.status !== "rejected" && (
              <span className="block font-medium">
                {formatMoney(
                  r.refund.status === "received" ? r.refund.receivedMinor : openAmount(r.refund),
                  r.order.currency,
                  account.locale,
                )}
              </span>
            )}
            <Status tone={ask ? "warning" : returnTone(r.status)}>
              {isShort ? t("Still missing") : ask ? t("Ask the shop") : t(RETURN_LABELS[r.status])}
            </Status>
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
          pending.length
            ? t("{amounts} still to come back.", {
                amounts: new Intl.ListFormat(t.language, { type: "conjunction" }).format(pending),
              })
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
                <p className="text-muted">{t("No return window is open right now.")}</p>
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
