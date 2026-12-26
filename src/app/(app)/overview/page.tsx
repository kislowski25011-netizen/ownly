import { PackageOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BarChart, Meter } from "@/components/ui/bar-chart";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderRow } from "@/features/orders/components/order-row";
import { NoticeList } from "@/features/overview/components/notices";
import { loadOverview } from "@/features/overview/queries";
import { LoadSamples, RemoveSamples } from "@/features/samples/buttons";
import { formatDay, formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Overview" };

const more = "text-sm text-muted underline decoration-line underline-offset-4 hover:text-ink hover:decoration-current";

export default async function OverviewPage() {
  const account = await getAccount();
  const data = await loadOverview(account);
  const money = (minor: number, currency = account.currency) => formatMoney(minor, currency, account.locale);
  const title = account.name ? `Hello ${account.name.split(" ")[0]}` : "Overview";

  if (data.orders.length === 0) {
    return (
      <>
        <PageHeader title={title} />
        <Empty
          icon={PackageOpen}
          title="Add your first order"
          action={
            <>
              <Button asChild>
                <Link href="/orders/new">Add order</Link>
              </Button>
              <LoadSamples />
            </>
          }
        >
          Start with something you might send back. OWNLY AI works out the return deadline and keeps the invoice, refund
          and warranty with it.
        </Empty>
      </>
    );
  }

  const { budget } = data;
  return (
    <>
      <PageHeader title={title} />
      {data.hasSamples && (
        <div className="mb-8 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sunken px-4 py-2 text-sm sm:px-5">
          <span>You are looking at sample data. None of these purchases are real.</span>
          <RemoveSamples quiet />
        </div>
      )}
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_19rem] xl:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          <Section title="Needs your attention">
            <NoticeList notices={data.notices} />
          </Section>
          {data.onTheWay.length > 0 && (
            <Section
              title="On the way"
              action={
                <Link href="/tracking" className={more}>
                  All deliveries
                </Link>
              }
            >
              <Panel className="overflow-hidden">
                <ul className="divide-y">
                  {data.onTheWay.slice(0, 4).map((o) => (
                    <OrderRow key={o.id} order={o} account={account} />
                  ))}
                </ul>
              </Panel>
            </Section>
          )}
          {data.recent.length > 0 && (
            <Section
              title="Recently bought"
              action={
                <Link href="/orders" className={more}>
                  All orders
                </Link>
              }
            >
              <Panel className="overflow-hidden">
                <ul className="divide-y">
                  {data.recent.map((o) => (
                    <OrderRow key={o.id} order={o} account={account} />
                  ))}
                </ul>
              </Panel>
            </Section>
          )}
        </div>

        <aside aria-label="Money" className="grid min-w-0 content-start gap-10 md:grid-cols-2 xl:grid-cols-1">
          <section className="min-w-0">
            <h2 className="mb-3 flex min-h-9 items-center text-lg">Spending</h2>
            <p>
              <span className="text-2xl font-semibold tracking-[-0.015em]">{money(data.spentMinor)}</span>{" "}
              <span className="text-muted">in {formatMonth(account.today.slice(0, 7)).split(" ")[0]}</span>
            </p>
            {budget ? (
              <div className="mt-3">
                <Meter ratio={budget.ratio} label={`${budget.budget.label ?? "Monthly"} budget used`} />
                <p className="mt-2 text-sm text-muted">
                  {budget.remainingMinor >= 0
                    ? `${money(budget.remainingMinor, budget.budget.currency)} left of ${money(budget.budget.amountMinor, budget.budget.currency)}`
                    : `${money(-budget.remainingMinor, budget.budget.currency)} over ${money(budget.budget.amountMinor, budget.budget.currency)}`}
                  {budget.budget.label &&
                    `, ${budget.budget.label} until ${formatDay(budget.range.end, account.locale)}`}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm">
                <Link href="/spending" className={more}>
                  Set a monthly budget
                </Link>
              </p>
            )}
            <div className="mt-6">
              <BarChart
                label="Spending in the last six months"
                bars={data.months.map((m) => ({
                  key: m.month,
                  label: formatMonth(m.month, "short"),
                  value: m.minor,
                  text: formatMoney(m.minor, account.currency, account.locale, { rounded: true }),
                  highlight: m.month === account.today.slice(0, 7),
                }))}
              />
            </div>
          </section>

          <div className="grid content-start gap-10">
            {data.openReturns > 0 && (
              <section>
                <h2 className="mb-1 text-lg">Money coming back</h2>
                <p>
                  <span className="text-2xl font-semibold tracking-[-0.015em]">{money(data.openRefundMinor)}</span>{" "}
                  <span className="text-muted">
                    from {data.openReturns} open {data.openReturns === 1 ? "return" : "returns"}
                  </span>
                </p>
                <p className="mt-1">
                  <Link href="/returns" className={more}>
                    Check returns
                  </Link>
                </p>
              </section>
            )}
            {data.insights.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg">Worth knowing</h2>
                <ul className="grid gap-4">
                  {data.insights.map((i) => (
                    <li key={i.id}>
                      {i.href ? (
                        <Link href={i.href} className="font-medium underline-offset-4 hover:underline">
                          {i.text}
                        </Link>
                      ) : (
                        <span className="font-medium">{i.text}</span>
                      )}
                      <p className="text-sm text-muted">{i.because}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
