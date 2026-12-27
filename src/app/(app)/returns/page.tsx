import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { Horizon } from "@/components/ui/horizon";
import { PageHeader, rowStyle, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { currentOrders } from "@/features/orders/queries";
import { OPEN_RETURN_STATUSES, RETURN_LABELS } from "@/features/returns/lifecycle";
import { canStillGoBack } from "@/features/returns/pieces";
import { listReturns, type ReturnRecord } from "@/features/returns/queries";
import { openRefunds } from "@/features/returns/refund";
import { orderRows, returnRows } from "@/features/overview/horizon";
import { SampleNote } from "@/features/samples/note";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const generateMetadata = titled("Returns");

export default async function ReturnsPage() {
  const t = await getT();
  const account = await getAccount();
  const [returns, orders] = await Promise.all([listReturns(account), currentOrders(account)]);
  const open = returns.filter((r) => OPEN_RETURN_STATUSES.includes(r.status));
  const past = returns.filter((r) => !OPEN_RETURN_STATUSES.includes(r.status));
  const returnable = orders.filter(canStillGoBack).sort((a, b) => a.returnWindow.daysLeft! - b.returnWindow.daysLeft!);
  // One amount per currency: francs and euros are never added up, and none is left out.
  const pending = openRefunds(open).map((x) => formatMoney(x.minor, x.currency, account.locale));

  /** What happened in the end, with the day the person gave for it. */
  const outcome = (r: ReturnRecord) => {
    const on = r.status === "refunded" ? r.refund?.receivedOn : null;
    return on
      ? t("Refunded {date}", { date: formatDay(on, account.locale, account.today) })
      : t(RETURN_LABELS[r.status]);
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
                <Horizon
                  rows={returnRows(open, orders, account)}
                  context={account}
                  label={t("Open||not finished")}
                  legend={returnable.length === 0}
                  more={50}
                />
              </Section>
            )}
            <Section title={t("Can still go back")}>
              {returnable.length ? (
                <Horizon
                  rows={orderRows(returnable, account)}
                  context={account}
                  label={t("Can still go back")}
                  more={50}
                />
              ) : (
                <p className="text-muted">{t("No return window is open right now.")}</p>
              )}
            </Section>
            {past.length > 0 && (
              <Section title={t("Finished")}>
                <ul className="divide-y">
                  {past.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/returns/${r.id}`}
                        className={cn(rowStyle, "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 py-3")}
                      >
                        <span className="truncate font-medium">{r.items.map((i) => i.name).join(", ")}</span>
                        <span className="text-right font-medium">
                          {r.refund && r.refund.receivedMinor > 0
                            ? formatMoney(r.refund.receivedMinor, r.order.currency, account.locale)
                            : null}
                        </span>
                        <span className="truncate text-sm text-muted">{r.order.retailer}</span>
                        <span className="text-right text-sm text-muted">{outcome(r)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </>
        )}
      </div>
      {(returns.some((r) => r.order.isSample) || returnable.some((o) => o.isSample)) && <SampleNote t={t} />}
    </>
  );
}
