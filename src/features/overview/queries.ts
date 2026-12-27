import "server-only";
import type { Account } from "@/features/account/context";
import { buildAnswer } from "@/features/insights/answer";
import { buildInsights, buildNotices } from "@/features/insights/insights";
import { currentOrders, listCategories } from "@/features/orders/queries";
import { listReturns } from "@/features/returns/queries";
import { activeBudget, spendByCategory } from "@/features/spending/calculations";
import { loadBudgets, loadSpendingOrders } from "@/features/spending/queries";
import { addDays, monthOf, monthRange, shiftMonth, todayIn } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { waitingElsewhere, orderRows } from "./horizon";
import { buildGlance, PERIODS } from "./glance";

/** Everything the start page shows, loaded in parallel. */
export async function loadOverview(account: Account) {
  const month = monthOf(account.today);
  const range = monthRange(month);
  const [orders, returns, budgets, categories, review, dismissed, added] = await Promise.all([
    currentOrders(account),
    listReturns(account),
    loadBudgets(account),
    listCategories(account),
    account.db.from("documents").select("id, title").eq("extraction_status", "extracted").limit(20),
    account.db.from("dismissed_notices").select("notice_key"),
    account.db.from("documents").select("id, title, created_at").order("created_at", { ascending: false }).limit(1),
  ]);
  // A custom budget period can start before the months shown here.
  const from = [
    monthRange(shiftMonth(month, 1 - Math.max(...PERIODS))).start,
    ...budgets.flatMap((b) => (b.startsOn && b.endsOn && b.endsOn >= account.today ? [b.startsOn] : [])),
  ].sort()[0];
  const to = [
    range.end,
    ...budgets.flatMap((b) => (b.startsOn && b.startsOn <= account.today && b.endsOn ? [b.endsOn] : [])),
  ]
    .sort()
    .at(-1)!;
  const spending = await loadSpendingOrders(account, from, to);

  const money = (minor: number, currency: string) => formatMoney(minor, currency, account.locale);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const budget = activeBudget(budgets, spending, account.today);
  const hidden = new Set(dismissed.data?.map((d) => d.notice_key));
  const byCategory = spendByCategory(spending, range, account.currency);

  const documents = review.data ?? [];
  const latest = added.data?.[0];
  const notices = buildNotices({
    today: account.today,
    orders,
    returns,
    budget,
    documentsToReview: documents,
    money,
    day: (date) => formatDay(date, account.locale, account.today),
    t: account.t,
  });
  const answer = buildAnswer({ notices, hidden, orders, today: account.today, locale: account.locale, t: account.t });
  const rows = orderRows(orders, account);

  return {
    orders,
    answer,
    rows,
    also: waitingElsewhere(answer, rows),
    glance: buildGlance({
      orders,
      spending,
      document: latest
        ? { id: latest.id, title: latest.title, createdOn: todayIn(account.timezone, new Date(latest.created_at)) }
        : null,
      today: account.today,
      locale: account.locale,
      currency: account.currency,
      dayOf: (moment) => todayIn(account.timezone, new Date(moment)),
      t: account.t,
    }),
    budget,
    insights: buildInsights({
      t: account.t,
      orders: spending,
      month,
      currency: account.currency,
      today: account.today,
      categoryName: (id) => names.get(id ?? "") ?? account.t("No category"),
      categories: byCategory,
      money,
      deliveredWithoutInvoice: orders.filter(
        (o) =>
          o.status === "delivered" &&
          o.orderedOn >= addDays(account.today, -180) &&
          !o.documents.some((d) => d.kind === "invoice"),
      ).length,
      recentProducts: orders
        .filter((o) => o.orderedOn >= addDays(account.today, -180) && o.returns.length === 0)
        .flatMap((o) => o.items.map((i) => i.name)),
    }),
  };
}
