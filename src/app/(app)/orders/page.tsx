import { getT, titled } from "@/i18n/server";
import { PackageOpen, Plus, SearchX } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader, Panel } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { OrderFilterBar } from "@/features/orders/components/filters";
import { OrderRow } from "@/features/orders/components/order-row";
import { listCategories, listRetailers, searchOrders } from "@/features/orders/queries";
import { isOrderStatus } from "@/features/orders/status";
import { LoadSamples } from "@/features/samples/buttons";
import { isIsoDate } from "@/lib/dates";
import { uuid } from "@/lib/validation";

export const generateMetadata = titled("Orders");

const SORTS = ["newest", "oldest", "highest"] as const;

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
  const pageHref = (n: number) => {
    const p = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
    p.set("page", String(n));
    return `/orders?${p}`;
  };

  return (
    <>
      <PageHeader
        title={t("Orders")}
        actions={
          <Button asChild>
            <Link href="/orders/new">
              <Plus aria-hidden />
              {t("Add order")}
            </Link>
          </Button>
        }
      />
      {total === 0 && !filtered && page === 1 ? (
        <Empty
          icon={PackageOpen}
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
          <p role="status" className="mb-2 text-sm text-muted">
            {t.count(total, "1 order", "{n} orders")}
          </p>
          {orders.length === 0 ? (
            <Empty icon={SearchX} title={t("No order matches")}>
              {t("Try a shorter word, or clear the filters.")}
            </Empty>
          ) : (
            <Panel className="overflow-hidden">
              <ul className="divide-y">
                {orders.map((o) => (
                  <OrderRow key={o.id} order={o} account={account} />
                ))}
              </ul>
            </Panel>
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
