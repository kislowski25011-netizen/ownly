import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BarChart, Meter } from "@/components/ui/bar-chart";
import { AnimatedMoney } from "@/components/ui/animated-money";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, Section } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { listCategories } from "@/features/orders/queries";
import {
  monthBudget,
  netSpend,
  otherCurrencies,
  periodStatus,
  spendByCategory,
  spendByMonth,
  totalSpend,
} from "@/features/spending/calculations";
import { DefaultBudget, MonthBudgets, PeriodBudget, RemoveBudget } from "@/features/spending/components/budgets";
import { loadBudgets, loadSpendingOrders } from "@/features/spending/queries";
import { isMonth, monthOf, monthRange, shiftMonth } from "@/lib/dates";
import { formatDate, formatDay, formatMonth } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = { title: "Spending" };

/** Budgets can be planned this far ahead. */
const MONTHS_AHEAD = 11;

export default async function SpendingPage({ searchParams }: PageProps<"/spending">) {
  const { month: asked } = await searchParams;
  const account = await getAccount();
  const thisMonth = monthOf(account.today);
  const lastMonth = shiftMonth(thisMonth, MONTHS_AHEAD);
  const month = isMonth(asked) && asked <= lastMonth ? asked : thisMonth;
  const range = monthRange(month);
  const [budgets, categories] = await Promise.all([loadBudgets(account), listCategories(account)]);
  const periods = budgets.filter((b) => b.startsOn && b.endsOn && !b.month);
  const single = budgets.filter((b) => b.month && b.month >= thisMonth).reverse();
  // Six months fit in the dialog. It starts at the month on screen when that one would not be included.
  const planFrom = month < thisMonth || month > shiftMonth(thisMonth, 5) ? month : thisMonth;
  const from = [monthRange(shiftMonth(month, -11)).start, ...periods.map((p) => p.startsOn!)].sort()[0];
  const to = [range.end, ...periods.map((p) => p.endsOn!)].sort().at(-1)!;
  const orders = await loadSpendingOrders(account, from, to);

  const money = (minor: number, currency = account.currency) => formatMoney(minor, currency, account.locale);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const total = totalSpend(orders, range, account.currency);
  const byCategory = spendByCategory(orders, range, account.currency);
  // Leading empty months are cut, so a new account does not start with a row of zeros.
  const year = spendByMonth(orders, month, 12, account.currency);
  const months = year.slice(
    Math.min(
      6,
      Math.max(
        0,
        year.findIndex((m) => m.minor > 0),
      ),
    ),
  );
  const others = otherCurrencies(orders, range, account.currency);
  const budget = monthBudget(budgets, orders, month);
  const defaultBudget = budgets.find((b) => !b.startsOn);
  const inMonth = orders
    .filter((o) => o.orderedOn >= range.start && o.orderedOn <= range.end && o.status !== "cancelled")
    .sort((a, b) => netSpend(b) - netSpend(a));
  const refunded = inMonth
    .filter((o) => o.currency === account.currency)
    .reduce((s, o) => s + Math.min(o.refundedMinor, o.totalMinor), 0);

  return (
    <>
      <PageHeader
        title="Spending"
        actions={
          <nav aria-label="Month" className="flex items-center gap-1">
            <Button asChild variant="quiet" size="icon">
              <Link href={`/spending?month=${shiftMonth(month, -1)}`} aria-label="Previous month" scroll={false}>
                <ChevronLeft aria-hidden />
              </Link>
            </Button>
            <span className="min-w-32 text-center font-medium">{formatMonth(month)}</span>
            {month < lastMonth ? (
              <Button asChild variant="quiet" size="icon">
                <Link href={`/spending?month=${shiftMonth(month, 1)}`} aria-label="Next month" scroll={false}>
                  <ChevronRight aria-hidden />
                </Link>
              </Button>
            ) : (
              <span className="size-10" />
            )}
          </nav>
        }
      />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="grid min-w-0 content-start gap-10">
          <section>
            <h2 className="sr-only">Total</h2>
            <p className="text-[2.5rem] leading-none font-semibold tracking-[-0.025em]">
              <AnimatedMoney minor={total} currency={account.currency} locale={account.locale} />
            </p>
            <p className="mt-2 text-muted">
              {inMonth.length === 0 ? (
                month > thisMonth ? (
                  "This month has not started yet."
                ) : (
                  "No orders this month."
                )
              ) : (
                <>
                  {inMonth.length === 1 ? "1 order" : `${inMonth.length} orders`}
                  {refunded > 0 && `, after ${money(refunded)} in refunds`}.
                </>
              )}
              {others.length > 0 &&
                ` Also ${others.map((o) => money(o.minor, o.currency)).join(" and ")}, not converted.`}
            </p>
            {budget && (
              <div className="mt-5 max-w-md">
                <Meter ratio={budget.ratio} label="Budget used this month" />
                <p className="mt-2 text-sm text-muted">
                  {budget.remainingMinor >= 0
                    ? `${money(budget.remainingMinor, budget.budget.currency)} left of ${money(budget.budget.amountMinor, budget.budget.currency)}`
                    : `${money(-budget.remainingMinor, budget.budget.currency)} over your ${money(budget.budget.amountMinor, budget.budget.currency)} budget`}
                </p>
              </div>
            )}
          </section>
          {months.some((m) => m.minor > 0) && (
            <Section title="Month by month">
              <BarChart
                label="Spending per month"
                bars={months.map((m) => ({
                  key: m.month,
                  label: formatMonth(m.month, "short"),
                  value: m.minor,
                  text: formatMoney(m.minor, account.currency, account.locale, { rounded: true }),
                  highlight: m.month === month,
                }))}
              />
              <details className="mt-3 text-sm">
                <summary className="w-fit text-muted hover:text-ink">Show as table</summary>
                <table className="mt-2 w-full max-w-sm">
                  <thead className="sr-only">
                    <tr>
                      <th>Month</th>
                      <th>Spent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...months].reverse().map((m) => (
                      <tr key={m.month} className="border-b">
                        <td className="py-1.5">{formatMonth(m.month)}</td>
                        <td className="py-1.5 text-right">{money(m.minor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </Section>
          )}
          {inMonth.length > 0 && (
            <Section title="Orders this month">
              <Panel className="overflow-hidden">
                <ul className="divide-y">
                  {inMonth.slice(0, 10).map((o) => (
                    <li key={o.id}>
                      <Link
                        href={`/orders/${o.id}`}
                        className="flex justify-between gap-4 px-4 py-3 hover:bg-sunken/60 focus-visible:-outline-offset-2 sm:px-5"
                      >
                        <span>
                          {o.retailer}
                          <span className="text-muted">, {formatDay(o.orderedOn, account.locale)}</span>
                        </span>
                        <span className="font-medium">{money(netSpend(o), o.currency)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
              {inMonth.length > 10 && (
                <p className="mt-2 text-sm">
                  <Link
                    href={`/orders?from=${range.start}&to=${range.end}`}
                    className="underline decoration-line underline-offset-4"
                  >
                    All {inMonth.length} orders
                  </Link>
                </p>
              )}
            </Section>
          )}
        </div>
        <aside
          aria-label="Categories and budgets"
          className="grid min-w-0 content-start gap-10 md:grid-cols-2 lg:grid-cols-1"
        >
          <section>
            <h2 className="mb-3 flex min-h-9 items-center text-lg">Categories</h2>
            {byCategory.length === 0 ? (
              <p className="text-muted">Nothing to split yet.</p>
            ) : (
              <ul className="grid gap-3.5">
                {byCategory.map((c) => (
                  <li key={c.categoryId ?? "none"}>
                    <Link
                      href={
                        c.categoryId
                          ? `/orders?category=${c.categoryId}&from=${range.start}&to=${range.end}`
                          : `/orders?from=${range.start}&to=${range.end}`
                      }
                      className="group block rounded-sm"
                    >
                      <span className="flex justify-between gap-3 text-sm">
                        <span className="underline-offset-4 group-hover:underline">
                          {names.get(c.categoryId ?? "") ?? "No category"}
                        </span>
                        <span>{money(c.minor)}</span>
                      </span>
                      <span
                        aria-hidden
                        className="mt-1.5 block h-1.5 rounded-full bg-accent"
                        style={{ width: `${Math.max(1.5, (c.minor / byCategory[0].minor) * 100)}%` }}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
              <h2 className="text-lg">Budgets</h2>
            </div>
            <div className="flex items-center justify-between gap-3 border-b pb-3">
              <p>
                <span className="block font-medium">Every month</span>
                <span className="block text-sm text-muted">
                  {defaultBudget ? money(defaultBudget.amountMinor, defaultBudget.currency) : "Not set"}
                </span>
              </p>
              <span className="flex shrink-0">
                <DefaultBudget
                  amount={defaultBudget?.amountMinor ?? null}
                  currency={account.currency}
                  locale={account.locale}
                />
                {defaultBudget && <RemoveBudget id={defaultBudget.id} name="monthly budget" />}
              </span>
            </div>
            {single.length > 0 && (
              <ul className="border-b py-2">
                {single.map((b) => (
                  <li key={b.id}>
                    <Link
                      href={`/spending?month=${b.month}`}
                      scroll={false}
                      aria-current={b.month === month ? "true" : undefined}
                      className="-mx-2 flex justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-sunken aria-[current]:font-medium"
                    >
                      <span>{b.label}</span>
                      <span>{money(b.amountMinor, b.currency)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <ul>
              {periods.map((b) => {
                const status = periodStatus(b, orders)!;
                return (
                  <li key={b.id} className="border-b py-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0">
                        <span className="block truncate font-medium">{b.label}</span>
                        <span className="block text-sm text-muted">
                          {formatDay(b.startsOn!, account.locale)} to {formatDate(b.endsOn!, account.locale)}
                        </span>
                      </p>
                      <span className="flex">
                        <PeriodBudget
                          period={{
                            id: b.id,
                            label: b.label!,
                            startsOn: b.startsOn!,
                            endsOn: b.endsOn!,
                            amount: b.amountMinor,
                          }}
                          currency={b.currency}
                          locale={account.locale}
                        />
                        <RemoveBudget id={b.id} name={b.label!} />
                      </span>
                    </div>
                    <Meter ratio={status.ratio} label={`${b.label} budget used`} className="mt-2" />
                    <p className="mt-1.5 text-sm text-muted">
                      {money(status.spentMinor, b.currency)} of {money(b.amountMinor, b.currency)}
                    </p>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <MonthBudgets
                key={planFrom}
                months={Array.from({ length: 6 }, (_, i) => {
                  const m = shiftMonth(planFrom, i);
                  return { month: m, amount: budgets.find((b) => b.month === m)?.amountMinor ?? null };
                })}
                usual={defaultBudget ? money(defaultBudget.amountMinor, defaultBudget.currency) : null}
                currency={account.currency}
                locale={account.locale}
              />
              <PeriodBudget
                period={{ label: "", startsOn: account.today, endsOn: monthRange(thisMonth).end, amount: null }}
                currency={account.currency}
                locale={account.locale}
              />
            </div>
          </section>
          <p className="text-sm text-muted md:col-span-2 lg:col-span-1">
            Only orders saved in OWNLY AI count. A refund reduces the month of the purchase.
          </p>
        </aside>
      </div>
    </>
  );
}
