import { getT, titled } from "@/i18n/server";
import { LayoutGrid, List } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { getAccount } from "@/features/account/context";
import { mailSetup } from "@/features/mail/address";
import { MailFinds } from "@/features/mail/components/mail-finds";
import { getMailAddress, listWaitingMails } from "@/features/mail/queries";
import { OrderFilterBar } from "@/features/orders/components/filters";
import { OrderTable, OrderTile } from "@/features/orders/components/order-tile";
import { ShopPhotos } from "@/features/orders/components/shop-photos";
import { groupOrders } from "@/features/orders/groups";
import { listCategories, listRetailers, searchOrders } from "@/features/orders/queries";
import { isOrderStatus } from "@/features/orders/status";
import { LoadSamples } from "@/features/samples/buttons";
import { SampleCredit } from "@/features/samples/credit";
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
  const [{ orders, total, page, pageCount }, retailers, categories, mails, mailAddress] = await Promise.all([
    searchOrders(account, filters),
    listRetailers(account),
    listCategories(account),
    listWaitingMails(account),
    getMailAddress(account),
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
  // What needs attention comes first. That only works while all orders are here and nobody asked for another order.
  const sort = filters.sort ?? "newest";
  const groups =
    sort === "newest" && pageCount === 1 && !filters.status
      ? groupOrders(orders).map((g) => ({ ...g, name: t(g.title) }))
      : sort === "newest" || sort === "oldest"
        ? [...new Set(orders.map((o) => monthOf(o.orderedOn)))].map((month) => ({
            key: month,
            name: formatMonth(month, "long", account.locale),
            orders: orders.filter((o) => monthOf(o.orderedOn) === month),
          }))
        : [{ key: "all", name: null, orders }];

  return (
    <>
      <PageHeader title={t("Orders")} />
      <MailFinds mails={mails} account={{ locale: account.locale, currency: account.currency, today: account.today }} />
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
          {mailSetup() && !mailAddress && (
            <>
              {" "}
              {t.rich("They can also come from your emails by themselves. {link}", {
                link: (
                  <Link href="/settings#mail" className="underline underline-offset-4">
                    {t("Set it up")}
                  </Link>
                ),
              })}
            </>
          )}
        </Empty>
      ) : (
        <>
          <OrderFilterBar retailers={retailers} categories={categories}>
            <div className="flex min-h-9 items-center justify-between gap-4 max-md:w-full md:pb-1.5">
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
          </OrderFilterBar>
          <ShopPhotos items={orders.flatMap((o) => o.items.filter((i) => i.photoWaiting).map((i) => i.id))} />
          {orders.length === 0 ? (
            <Empty title={t("No order matches")}>{t("Try a shorter word, or clear the filters.")}</Empty>
          ) : (
            groups.map(({ key, name, orders: group }) => (
              <section key={key} className="mt-12 first-of-type:mt-7">
                <h2 className={cn("mb-4 flex items-baseline gap-2.5 text-lg", !name && "sr-only")}>
                  {name ?? t("Orders")}
                  {name && <span className="text-sm font-normal text-muted">{group.length}</span>}
                </h2>
                {asList ? (
                  <OrderTable orders={group} account={account} caption={name ?? t("Orders")} />
                ) : (
                  <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] sm:gap-x-6 sm:gap-y-9">
                    {group.map((o) => (
                      <OrderTile key={o.id} order={o} account={account} place={orders.indexOf(o)} />
                    ))}
                  </ul>
                )}
              </section>
            ))
          )}
          {orders.some((o) => o.items.some((i) => i.photo && i.samplePhoto)) && <SampleCredit className="mt-12" />}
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
