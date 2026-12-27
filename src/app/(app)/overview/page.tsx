import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { Meter } from "@/components/ui/bar-chart";
import { Button } from "@/components/ui/button";
import { Horizon } from "@/components/ui/horizon";
import { linkStyle, rowStyle } from "@/components/ui/page";
import { getAccount, type Account } from "@/features/account/context";
import { OrderLink } from "@/features/orders/components/order-link";
import { orderHeadline } from "@/features/orders/lifeline";
import { OverviewAnswerView } from "@/features/overview/components/answer";
import { loadOverview } from "@/features/overview/queries";
import { LoadSamples } from "@/features/samples/buttons";
import { SampleNote } from "@/features/samples/note";
import { addDays } from "@/lib/dates";
import { formatDay, formatMonth, formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const generateMetadata = titled("Overview");

const more = cn("text-sm text-muted", linkStyle);

export default async function OverviewPage() {
  const t = await getT();
  const account = await getAccount();
  const data = await loadOverview(account);
  if (data.orders.length === 0) return <NewHere account={account} />;

  const { budget, toReview } = data;
  const [insight] = data.insights;
  const money = (minor: number, currency = account.currency) => formatMoney(minor, currency, account.locale);
  const note =
    toReview.length > 0
      ? {
          href: toReview.length === 1 ? `/documents/${toReview[0]}` : "/documents",
          text: t.count(toReview.length, "Check the details from a document", "Check the details from {n} documents"),
          because: t("Nothing is saved to an order until you confirm"),
        }
      : insight && { href: insight.href ?? "/spending", text: insight.text, because: insight.because };

  return (
    <div className="lg:pt-2">
      <OverviewAnswerView answer={data.answer} orders={data.orders} account={account} />

      {(data.rows.length > 0 || data.alsoOpen.length > 0) && (
        <section aria-label={t("What ends when")} className="mt-9 sm:mt-14">
          {data.rows.length > 0 && (
            <Horizon rows={data.rows} context={account} label={t("What ends when")} carrierDates={data.carrierDates} />
          )}
          {data.alsoOpen.length > 0 && (
            <div
              className={cn(
                "grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[9.5rem_minmax(0,1fr)]",
                data.rows.length > 0 && "mt-6",
              )}
            >
              <h2 className="text-sm">{t("Also open")}</h2>
              <ul className="grid gap-1">
                {data.alsoOpen.map((o) => (
                  <li key={o.id}>
                    <Link href={o.href} className={cn("inline-block min-h-6 break-words text-muted", linkStyle)}>
                      {o.text}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <div className="mt-10 grid gap-10 sm:mt-16 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-16">
        <section className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h2 className="text-lg">{t("Recently bought")}</h2>
            <Link href="/orders" className={more}>
              {t("All orders")}
            </Link>
          </div>
          <ul className="divide-y border-t">
            {data.recent.map((o) => (
              <li key={o.id}>
                <OrderLink id={o.id} className={cn(rowStyle, "grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-4 py-3")}>
                  <span className="col-span-2 truncate font-medium">{o.title}</span>
                  <span className="text-right font-medium">{money(o.totalMinor, o.currency)}</span>
                  <span className="truncate text-sm text-muted">
                    {o.retailer.name},{" "}
                    {o.orderedOnKnown
                      ? formatDay(o.orderedOn, account.locale, account.today)
                      : t("order date not given")}
                  </span>
                  <span className="col-span-2 text-right text-sm text-muted">{orderHeadline(o, account).text}</span>
                </OrderLink>
              </li>
            ))}
          </ul>
        </section>

        <section className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-4">
            <h2 className="text-lg">{formatMonth(account.today.slice(0, 7), "name", account.locale)}</h2>
            <Link href="/spending" className={more}>
              {t("Spending")}
            </Link>
          </div>
          <p className="text-2xl font-semibold tracking-[-0.015em]">{money(data.spentMinor)}</p>
          {budget ? (
            <>
              <Meter
                ratio={budget.ratio}
                label={t("Budget used")}
                text={t("{spent} of {budget} spent", {
                  spent: money(budget.budget.amountMinor - budget.remainingMinor, budget.budget.currency),
                  budget: money(budget.budget.amountMinor, budget.budget.currency),
                })}
                className="mt-3 mb-2"
              />
              <p className="text-sm text-muted">
                {t(budget.remainingMinor >= 0 ? "{rest} left of {budget}" : "{rest} over {budget}", {
                  rest: money(Math.abs(budget.remainingMinor), budget.budget.currency),
                  budget: money(budget.budget.amountMinor, budget.budget.currency),
                })}
                {budget.budget.label &&
                  !budget.budget.month &&
                  `, ${budget.budget.label} ${t("until {date}", { date: formatDay(budget.range.end, account.locale, account.today) })}`}
              </p>
            </>
          ) : (
            <Link href="/spending" className={more}>
              {t("Set a monthly budget")}
            </Link>
          )}
          {note && (
            <p className="mt-6 border-t pt-4 text-sm">
              <Link href={note.href} className="font-medium underline-offset-4 hover:underline">
                {note.text}
              </Link>
              <span className="block text-muted">{note.because}</span>
            </p>
          )}
        </section>
      </div>
      {data.hasSamples && <SampleNote t={t} />}
    </div>
  );
}

/** The first visit: what this is for, and what a purchase looks like here. */
function NewHere({ account }: { account: Account }) {
  const { t, today, locale } = account;
  const end = addDays(today, 12);
  const date = formatNear(end, locale, today);
  return (
    <div className="max-w-3xl lg:pt-2">
      <h1 className="text-2xl tracking-[-0.022em] text-balance lg:text-answer">
        {t("Enter something you might send back.")}
      </h1>
      <p className="mt-3 max-w-[64ch] text-muted">
        {t("You will see until when it can go back and which money is still missing.")}
      </p>
      <div className="mt-5 flex flex-wrap gap-2 sm:mt-6 max-sm:[&>*]:flex-1">
        <Button asChild>
          <Link href="/orders/new">{t("Add order")}</Link>
        </Button>
        <LoadSamples />
      </div>
      <figure className="mt-9 sm:mt-14">
        <figcaption className="mb-4 text-sm text-muted">{t("This is what it will look like")}</figcaption>
        <Horizon
          label={t("This is what it will look like")}
          context={account}
          rows={[
            {
              id: "example",
              href: null,
              name: t("Winter boots"),
              shop: t("your shop"),
              amount: null,
              start: addDays(today, -2),
              end,
              estimated: true,
              tone: "accent",
              label: t("Return by {date}", { date }),
              spoken: t("Return by {date}, estimated", { date }),
            },
          ]}
        />
      </figure>
    </div>
  );
}
