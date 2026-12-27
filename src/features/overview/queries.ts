import "server-only";
import type { Account } from "@/features/account/context";
import { buildInsights, buildNotices } from "@/features/insights/insights";
import { currentOrders, listCategories } from "@/features/orders/queries";
import { canStillGoBack } from "@/features/returns/pieces";
import { listReturns } from "@/features/returns/queries";
import { openAmount } from "@/features/returns/refund";
import { activeBudget, spendByCategory, spendByMonth, totalSpend } from "@/features/spending/calculations";
import { loadBudgets, loadSpendingOrders } from "@/features/spending/queries";
import { addDays, monthOf, monthRange, shiftMonth } from "@/lib/dates";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";

/** Everything the start page shows, loaded in parallel. */
export async function loadOverview(account: Account) {
  const month = monthOf(account.today);
  const range = monthRange(month);
  const [orders, returns, budgets, categories, review, documents, dismissed] = await Promise.all([
    currentOrders(account),
    listReturns(account),
    loadBudgets(account),
    listCategories(account),
    account.db.from("documents").select("id, title").eq("extraction_status", "extracted").limit(20),
    account.db
      .from("documents")
      .select("id, title, kind, created_at")
      .order("created_at", { ascending: false })
      .limit(3),
    account.db.from("dismissed_notices").select("notice_key"),
  ]);
  // A custom budget period can start before the months shown here.
  const from = [
    monthRange(shiftMonth(month, -5)).start,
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

  return {
    orders,
    notices: buildNotices({
      today: account.today,
      orders,
      returns,
      budget,
      documentsToReview: review.data ?? [],
      money,
      day: (date) => formatDay(date, account.locale, account.today),
      t: account.t,
    }).filter((n) => !hidden.has(n.key)),
    onTheWay: orders.filter((o) => o.status === "ordered" || o.status === "shipped"),
    recent: orders.filter((o) => o.status === "delivered").slice(0, 5),
    deadlines: orders
      .filter(canStillGoBack)
      .sort((a, b) => a.returnWindow.deadline!.localeCompare(b.returnWindow.deadline!))
      .slice(0, 4),
    documents: documents.data ?? [],
    openRefundMinor: returns
      .filter((r) => openAmount(r.refund) > 0 && r.order.currency === account.currency)
      .reduce((s, r) => s + openAmount(r.refund), 0),
    openReturns: returns.filter((r) => ["initiated", "shipped", "received", "refund_pending"].includes(r.status))
      .length,
    budget,
    spentMinor: totalSpend(spending, range, account.currency),
    months: spendByMonth(spending, month, 6, account.currency),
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
    hasSamples: orders.some((o) => o.isSample),
  };
}
