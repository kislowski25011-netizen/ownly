import { getT, titled } from "@/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { HorizonRow } from "@/features/overview/horizon";
import { getAccount, type Account } from "@/features/account/context";
import { OverviewAnswerView } from "@/features/overview/components/answer";
import { Ends, Facts, Front } from "@/features/overview/components/facts";
import { loadOverview } from "@/features/overview/queries";
import { LoadSamples } from "@/features/samples/buttons";
import { addDays } from "@/lib/dates";
import { formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";

export const generateMetadata = titled("Overview");

export default async function OverviewPage() {
  const t = await getT();
  const account = await getAccount();
  const data = await loadOverview(account);
  if (data.orders.length === 0) return <NewHere account={account} />;

  const { budget } = data;
  const [insight] = data.insights;
  const money = (minor: number, currency: string) => formatMoney(minor, currency, account.locale);
  return (
    <Front answer={<OverviewAnswerView answer={data.answer} orders={data.orders} account={account} />}>
      <Facts
        rows={data.rows}
        glance={data.glance}
        also={data.also}
        extra={
          budget
            ? t(budget.remainingMinor >= 0 ? "{rest} left of {budget}" : "{rest} over {budget}", {
                budget: money(budget.budget.amountMinor, budget.budget.currency),
                rest: money(Math.abs(budget.remainingMinor), budget.budget.currency),
              })
            : (insight?.text ?? null)
        }
        account={account}
      />
    </Front>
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
    <Front
      answer={
        <>
          <h1 className="text-2xl tracking-[-0.022em] text-balance tall:lg:text-answer">
            {t("Enter something you might send back.")}
          </h1>
          <p className="mt-3 text-muted">
            {t("You will see until when it can go back and which money is still missing.")}
          </p>
          <div className="mt-5 flex flex-wrap gap-2 sm:mt-6 max-sm:[&>*]:flex-1">
            <Button asChild>
              <Link href="/orders/new">{t("Add order")}</Link>
            </Button>
            <LoadSamples />
          </div>
        </>
      }
    >
      <h2 id="example" className="text-sm text-muted">
        {t("This is what it will look like")}
      </h2>
      <ul aria-labelledby="example" className="mt-2 max-w-2xl">
        <Ends row={example} reach={{ past: 3, ahead: 7 }} account={account} />
      </ul>
    </Front>
  );
}
