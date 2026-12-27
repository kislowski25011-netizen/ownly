import "server-only";
import type { Account } from "@/features/account/context";
import { DOCUMENT_LABELS, WARRANTY_LABELS } from "@/features/documents/kinds";
import type { DocumentKind } from "@/features/documents/kinds";
import { currentOrders, listCategories, searchOrders, type Order } from "@/features/orders/queries";
import { isOrderStatus, ORDER_LABELS } from "@/features/orders/status";
import { listReturns } from "@/features/returns/queries";
import { OPEN_RETURN_STATUSES, RETURN_LABELS } from "@/features/returns/lifecycle";
import { otherCurrencies, spendByCategory, totalSpend } from "@/features/spending/calculations";
import { loadSpendingOrders } from "@/features/spending/queries";
import { carrierName, SHIPMENT_LABELS } from "@/features/tracking/carriers";
import { findDocuments } from "@/features/search/documents";
import { todayIn, type IsoDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { estimateRights } from "./guarantees";
import type { RecordLink } from "./records";

type Lookup<T> = Promise<{ data: T; records: RecordLink[] }>;

const orderLink = (account: Account, o: Order): RecordLink => ({
  ref: `order:${o.id}`,
  href: `/orders/${o.id}`,
  title: o.title,
  detail: `${o.retailer.name}, ${formatDate(o.orderedOn, account.locale)}, ${formatMoney(o.totalMinor, o.currency, account.locale)}`,
});

const describeOrder = (account: Account, o: Order) => ({
  ref: `order:${o.id}`,
  shop: o.retailer.name,
  products: o.items.map((i) => `${i.quantity} x ${i.name}`),
  order_number: o.orderNumber,
  status: account.t(ORDER_LABELS[o.status]),
  ordered_on: o.orderedOn,
  delivered_on: o.deliveredOn,
  total: formatMoney(o.totalMinor, o.currency, account.locale),
  is_sample_data: o.isSample,
  parcels: o.shipments.map((s) => ({
    carrier: account.t.known(carrierName(s.carrier)),
    tracking_number: s.trackingNumber,
    status: account.t(SHIPMENT_LABELS[s.status]),
    expected_on: s.estimatedOn,
    status_reported_by: account.t(
      s.statusSource === "carrier" ? "reported by the carrier" : "entered by you, not live",
    ),
  })),
  return_window: {
    state: o.returnWindow.state,
    deadline: o.returnWindow.deadline,
    days_left: o.returnWindow.daysLeft,
    estimated: o.returnWindow.estimated,
    explanation: o.returnWindow.explanation,
  },
  has_invoice: o.documents.some((d) => d.kind === "invoice"),
});
export type OrderFacts = ReturnType<typeof describeOrder>;

const GUARANTEE_FIELDS = `
  id, status, ordered_on, delivered_on, bought_from_business, retailer:retailers (name, sellers),
  items:order_items (name, position, category:spending_categories (slug)),
  warranties (kind, ends_on, item:order_items (name))
` as const;

/** One purchase and everything that protects it: what the person saved, and the legal rights as an estimate. */
export type Guarantee = {
  ref: string;
  product: string;
  shop: string;
  delivered_on: IsoDate | null;
  saved: { kind: string; product: string | null; ends_on: IsoDate; ended: boolean }[];
  legal_rights_estimate: { at_least_until: IsoDate; ended: boolean } | null;
  /** Why there is no estimate. "saved": the person entered the legal rights, and their entry counts. */
  no_estimate_because: "saved" | "not delivered" | "unknown" | null;
};

/** Read-only questions the assistant can ask. Both engines (built-in and model) use exactly these. */
export function createLookups(account: Account) {
  return {
    async findOrders(input: {
      query?: string;
      status?: string;
      category?: string;
      from?: string;
      to?: string;
      limit?: number;
    }): Lookup<{ total: number; orders: OrderFacts[]; note?: string }> {
      let category: string | undefined;
      if (input.category) {
        const wanted = input.category.toLowerCase();
        category = (await listCategories(account)).find(
          (c) => c.slug === wanted || c.name.toLowerCase().includes(wanted),
        )?.id;
        if (!category) return { data: { total: 0, orders: [], note: "No such category." }, records: [] };
      }
      const { orders, total } = await searchOrders(account, {
        query: input.query,
        status: isOrderStatus(input.status) ? input.status : undefined,
        category,
        from: input.from,
        to: input.to,
        pageSize: input.limit ?? 10,
      });
      return {
        data: { total, orders: orders.map((o) => describeOrder(account, o)) },
        records: orders.map((o) => orderLink(account, o)),
      };
    },

    async returnable(): Lookup<{ orders: OrderFacts[] }> {
      const orders = (await currentOrders(account))
        .filter(
          (o) => (o.returnWindow.state === "open" || o.returnWindow.state === "due_soon") && o.returns.length === 0,
        )
        .sort((a, b) => (a.returnWindow.daysLeft ?? 0) - (b.returnWindow.daysLeft ?? 0));
      return {
        data: { orders: orders.map((o) => describeOrder(account, o)) },
        records: orders.map((o) => orderLink(account, o)),
      };
    },

    async returns(input: { onlyOpen: boolean }): Lookup<{
      returns: {
        ref: string;
        shop: string;
        products: string[];
        status: string;
        sent_on: string | null;
        refund_expected: string | null;
        refund_received: string | null;
      }[];
      open_total: string | null;
    }> {
      const all = (await listReturns(account)).filter(
        (r) => !input.onlyOpen || OPEN_RETURN_STATUSES.includes(r.status),
      );
      const pending = all.filter((r) => r.refund?.status === "pending" && r.order.currency === account.currency);
      return {
        data: {
          returns: all.map((r) => ({
            ref: `return:${r.id}`,
            shop: r.order.retailer,
            products: r.items.map((i) => `${i.quantity} x ${i.name}`),
            status: account.t(RETURN_LABELS[r.status]),
            sent_on: r.shippedOn,
            refund_expected: r.refund ? formatMoney(r.refund.expectedMinor, r.order.currency, account.locale) : null,
            refund_received:
              r.refund?.status === "received"
                ? formatMoney(r.refund.receivedMinor, r.order.currency, account.locale)
                : null,
          })),
          open_total: pending.length
            ? formatMoney(
                pending.reduce((s, r) => s + (r.refund?.expectedMinor ?? 0), 0),
                account.currency,
                account.locale,
              )
            : null,
        },
        records: all.map((r) => ({
          ref: `return:${r.id}`,
          href: `/returns/${r.id}`,
          title: account.t("Return to {shop}", { shop: r.order.retailer }),
          detail: `${account.t(RETURN_LABELS[r.status])}${r.refund ? `, ${formatMoney(r.refund.expectedMinor, r.order.currency, account.locale)}` : ""}`,
        })),
      };
    },

    async spending(input: { from: string; to: string }): Lookup<{
      from: string;
      to: string;
      total: string;
      orders: number;
      categories: { name: string; amount: string }[];
      other_currencies: string[];
      note: string;
    }> {
      const range = { start: input.from, end: input.to };
      const [orders, categories] = await Promise.all([
        loadSpendingOrders(account, input.from, input.to),
        listCategories(account),
      ]);
      const names = new Map(categories.map((c) => [c.id, c.name]));
      return {
        data: {
          from: input.from,
          to: input.to,
          total: formatMoney(totalSpend(orders, range, account.currency), account.currency, account.locale),
          orders: orders.filter((o) => o.status !== "cancelled").length,
          categories: spendByCategory(orders, range, account.currency).map((c) => ({
            name: names.get(c.categoryId ?? "") ?? account.t("No category"),
            amount: formatMoney(c.minor, account.currency, account.locale),
          })),
          other_currencies: otherCurrencies(orders, range, account.currency).map((o) =>
            formatMoney(o.minor, o.currency, account.locale),
          ),
          note: "Only orders recorded in OWNLY AI. Received refunds are already subtracted.",
        },
        records: [
          {
            ref: "page:spending",
            href: `/spending?month=${input.to.slice(0, 7)}`,
            title: account.t("Spending"),
            detail: account.t("Open the full breakdown"),
          },
        ],
      };
    },

    async documents(input: {
      query?: string;
      kind?: string;
    }): Lookup<{ documents: { ref: string; name: string; kind: string; shop: string | null; added_on: string }[] }> {
      const docs = await findDocuments(account, { query: input.query, kind: input.kind as DocumentKind | undefined });
      return {
        data: {
          documents: docs.map((d) => ({
            ref: `document:${d.id}`,
            name: d.title,
            kind: account.t(DOCUMENT_LABELS[d.kind]),
            shop: d.retailer,
            added_on: todayIn(account.timezone, new Date(d.createdAt)),
          })),
        },
        records: docs.map((d) => ({
          ref: `document:${d.id}`,
          href: `/documents/${d.id}`,
          title: d.title,
          detail: [account.t(DOCUMENT_LABELS[d.kind]), d.retailer].filter(Boolean).join(", "),
        })),
      };
    },

    /** Purchases matching the words, or the newest ones. Cancelled orders have nothing to claim. */
    async guarantees(input: { query?: string }): Lookup<{ total: number; purchases: Guarantee[] }> {
      const { data: found, error: searchError } = await account.db.rpc("search_orders", {
        p_query: input.query || undefined,
        p_limit: input.query ? 10 : 100,
      });
      if (searchError) throw new Error(`Could not search orders (${searchError.code}).`);
      if (found.length === 0) return { data: { total: 0, purchases: [] }, records: [] };
      const { data, error } = await account.db
        .from("orders")
        .select(GUARANTEE_FIELDS)
        .in(
          "id",
          found.map((f) => f.id),
        )
        .neq("status", "cancelled")
        .order("ordered_on", { ascending: false });
      if (error) throw new Error(`Could not load warranties (${error.code}).`);
      const kindName = (kind: string) =>
        account.t.known(WARRANTY_LABELS[kind as keyof typeof WARRANTY_LABELS]?.name ?? kind);
      const purchases = data.map((o): Guarantee & { href: string; orderedOn: IsoDate } => {
        const items = [...o.items].sort((a, b) => a.position - b.position);
        const legalSaved = o.warranties.some((w) => w.kind === "statutory");
        const estimate = legalSaved
          ? null
          : estimateRights({
              country: account.country,
              status: o.status,
              deliveredOn: o.delivered_on,
              soldByBusiness:
                o.bought_from_business === true || (o.bought_from_business === null && o.retailer.sellers === "shop"),
              items: items.map((i) => ({ name: i.name, category: i.category?.slug ?? null })),
            });
        return {
          ref: `order:${o.id}`,
          href: `/orders/${o.id}`,
          orderedOn: o.ordered_on,
          product:
            items.length > 1
              ? account.t("{product} and {n} more", { product: items[0]!.name, n: items.length - 1 })
              : (items[0]?.name ?? account.t("Order||noun")),
          shop: o.retailer.name,
          delivered_on: o.delivered_on,
          saved: o.warranties
            .map((w) => ({
              kind: kindName(w.kind),
              product: w.item?.name ?? null,
              ends_on: w.ends_on,
              ended: w.ends_on < account.today,
            }))
            .sort((a, b) => a.ends_on.localeCompare(b.ends_on)),
          legal_rights_estimate:
            estimate && "endsOn" in estimate
              ? { at_least_until: estimate.endsOn, ended: estimate.endsOn < account.today }
              : null,
          no_estimate_because: legalSaved
            ? "saved"
            : estimate && "missing" in estimate
              ? estimate.missing === "delivery"
                ? "not delivered"
                : "unknown"
              : null,
        };
      });
      return {
        data: {
          total: purchases.length,
          purchases: purchases.map(({ href: _href, orderedOn: _orderedOn, ...facts }) => facts),
        },
        records: purchases.map((p) => ({
          ref: p.ref,
          href: p.href,
          title: p.product,
          detail: `${p.shop}, ${formatDate(p.orderedOn, account.locale)}`,
        })),
      };
    },
  };
}
export type Lookups = ReturnType<typeof createLookups>;
