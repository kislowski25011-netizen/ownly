import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Horizon, type HorizonRow } from "@/components/ui/horizon";
import { getAccount, type Account } from "@/features/account/context";
import { OverviewAnswerView } from "@/features/overview/components/answer";
import { ExampleDesk } from "@/features/overview/components/example";
import { OverviewDesk } from "@/features/overview/components/overview-desk";
import { loadOverview } from "@/features/overview/queries";
import { exampleScene, isView } from "@/features/overview/scene";
import { LoadSamples } from "@/features/samples/buttons";
import { addDays } from "@/lib/dates";
import { formatDay, formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const generateMetadata = titled("Overview");

export default async function OverviewPage({ searchParams }: PageProps<"/overview">) {
  const t = await getT();
  const account = await getAccount();
  const [data, { view }] = await Promise.all([loadOverview(account), searchParams]);
  if (data.orders.length === 0) return <NewHere account={account} />;

  const { budget } = data;
  const [insight] = data.insights;
  const money = (minor: number, currency: string) => formatMoney(minor, currency, account.locale);
  const values = budget && {
    spent: money(budget.spentMinor, budget.budget.currency),
    budget: money(budget.budget.amountMinor, budget.budget.currency),
    rest: money(Math.abs(budget.remainingMinor), budget.budget.currency),
  };
  return (
    <OverviewDesk
      scene={data.scene}
      initialView={isView(view) ? view : "next"}
      answer={<OverviewAnswerView answer={data.answer} orders={data.orders} account={account} />}
      plain={
        <Horizon rows={data.rows} context={account} label={t("What ends when")} carrierDates={data.carrierDates} />
      }
      also={data.also}
      budget={
        budget && values
          ? {
              ratio: budget.ratio,
              text: t("{spent} of {budget} spent", values),
              rest: [
                t(budget.remainingMinor >= 0 ? "{rest} left of {budget}" : "{rest} over {budget}", values),
                budget.budget.label && !budget.budget.month && budget.budget.label,
                !budget.budget.month &&
                  budget.budget.label &&
                  t("until {date}", { date: formatDay(budget.range.end, account.locale, account.today) }),
              ]
                .filter(Boolean)
                .join(", "),
            }
          : null
      }
      hint={insight ? { href: insight.href ?? "/spending", text: insight.text, because: insight.because } : null}
    />
  );
}

/** The first visit: what this is for, and what a purchase looks like here. */
function NewHere({ account }: { account: Account }) {
  const { t, today, locale } = account;
  const end = addDays(today, 6);
  const date = formatNear(end, locale, today);
  const example: HorizonRow = {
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
  };
  return (
    <ExampleDesk
      {...exampleScene(example, account)}
      caption={`${t("This is what it will look like")}: ${example.name}, ${example.spoken}`}
      plain={<Horizon label={t("This is what it will look like")} context={account} rows={[example]} />}
    >
      <h1 className="max-w-3xl text-2xl tracking-[-0.022em] text-balance lg:text-answer">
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
    </ExampleDesk>
  );
}
