import { getT, titled } from "@/i18n/server";
import { LayoutGrid, List } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderFilterBar } from "@/features/orders/components/filters";
import { OrderTable, OrderTile } from "@/features/orders/components/order-tile";
import { listCategories, listRetailers, searchOrders } from "@/features/orders/queries";
import { isOrderStatus } from "@/features/orders/status";
import { LoadSamples } from "@/features/samples/buttons";
import { isIsoDate, monthOf } from "@/lib/dates";
import { formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Orders");

const SORTS = ["newest", "oldest", "highest", "lowest"] as const;

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const t = await getT();
  const raw = await searchParams;
  const read = (key: string) => (typeof raw[key] === "string" ? raw[key] : undefined);
  const id = (key: string) => (uuid.safeParse(read(key)).success ? read(key) : undefined);
  const date = (key: string) => {
    const v = read(key);
    return v && isIsoDate(v) ? v : undefined;
  };
  const status = read("status");
  const filters = {
    query: read("q")?.slice(0, 100),
    status: isOrderStatus(status) ? status : undefined,
    retailer: id("retailer"),
    category: id("category"),
    from: date("from"),
    to: date("to"),
    sort: SORTS.find((s) => s === read("sort")),
    page: Math.max(1, Math.trunc(Number(read("page"))) || 1),
  };
  const account = await getAccount();
  const [{ orders, total, page, pageCount }, retailers, categories] = await Promise.all([
    searchOrders(account, filters),
    listRetailers(account),
    listCategories(account),
  ]);
  const filtered = Object.entries(filters).some(([key, value]) => key !== "page" && key !== "sort" && value);
  const asList = read("view") === "list";
  const href = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    for (const [key, value] of Object.entries(changes))
      if (value === null) p.delete(key);
      else p.set(key, value);
    return p.size ? `/orders?${p}` : "/orders";
  };
  const pageHref = (n: number) => href({ page: String(n) });

  // An old bookmark can point behind the end of the list. Page 1 is better than "0 orders".
  if (orders.length === 0 && filters.page > 1) redirect(pageHref(1));
  // The pictures are one collection, their date stands below them. Sorted by price, a month would head a single order.
  const byMonth = asList && filters.sort !== "highest" && filters.sort !== "lowest";
  const months = byMonth ? [...new Set(orders.map((o) => monthOf(o.orderedOn)))] : [null];

  return (
    <>
      <PageHeader title={t("Orders")} />
      {total === 0 && !filtered && page === 1 ? (
        <Empty
          title={t("No orders yet")}
          action={
            <>
              <Button asChild>
                <Link href="/orders/new">{t("Add order")}</Link>
              </Button>
              <LoadSamples />
            </>
          }
        >
          {t("Every order you add gets its own timeline from delivery to warranty.")}
        </Empty>
      ) : (
        <>
          <OrderFilterBar retailers={retailers} categories={categories} />
          <div className="flex min-h-9 items-center justify-between gap-4">
            <p role="status" className="text-sm text-muted">
              {t.count(total, "1 order", "{n} orders")}
            </p>
            {orders.length > 0 && (
              <nav aria-label={t("View||how a list looks")} className="flex gap-0.5 rounded-md bg-sunken p-0.5">
                {(
                  [
                    ["Pictures", null, LayoutGrid],
                    ["List", "list", List],
                  ] as const
                ).map(([name, view, Icon]) => {
                  const current = asList === (view !== null);
                  return (
                    <Link
                      key={name}
                      href={href({ view })}
                      replace
                      scroll={false}
                      aria-current={current ? "true" : undefined}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-sm",
                        current ? "bg-surface font-medium shadow-lift" : "text-muted hover:text-ink",
                      )}
                    >
                      <Icon aria-hidden className="size-4" />
                      {t(name)}
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>
          {orders.length === 0 ? (
            <Empty title={t("No order matches")}>{t("Try a shorter word, or clear the filters.")}</Empty>
          ) : (
            months.map((month) => {
              const group = orders.filter((o) => month === null || monthOf(o.orderedOn) === month);
              const name = month ? formatMonth(month, "long", account.locale) : t("Orders");
              return (
                <section key={month} className="mt-10 first-of-type:mt-4">
                  <h2 className={month ? "mb-4 text-lg" : "sr-only"}>{name}</h2>
                  {asList ? (
                    <OrderTable orders={group} account={account} caption={name} />
                  ) : (
                    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] sm:gap-x-6 sm:gap-y-10">
                      {group.map((o, i) => (
                        <OrderTile key={o.id} order={o} account={account} place={i} />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
          {!asList && orders.some((o) => o.items.every((i) => !i.photo)) && (
            <p className="mt-10 text-sm text-muted">
              {t("White models stand for products without a photo. You can add your own on the page of the order.")}
            </p>
          )}
          {pageCount > 1 && (
            <nav aria-label={t("Pages")} className="mt-4 flex items-center justify-between gap-3 text-sm">
              {page > 1 ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={pageHref(page - 1)}>{t("Previous")}</Link>
                </Button>
              ) : (
                <span />
              )}
              <span className="text-muted">{t("Page {page} of {count}", { page, count: pageCount })}</span>
              {page < pageCount ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={pageHref(page + 1)}>{t("Next")}</Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}
