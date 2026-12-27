import "server-only";
import type { Account } from "@/features/account/context";
import { DOCUMENT_LABELS } from "@/features/documents/kinds";
import { searchOrders } from "@/features/orders/queries";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { findDocuments } from "./documents";
import { readYear, whyFound } from "./match";
import type { SearchHit } from "./types";

const PER_GROUP = 5;

export async function findEverywhere(account: Account, query: string): Promise<SearchHit[]> {
  const { t, locale } = account;
  const year = readYear(query);
  const [{ orders }, documents, ofYear] = await Promise.all([
    searchOrders(account, { query, pageSize: PER_GROUP }),
    findDocuments(account, { query, limit: PER_GROUP }),
    year ? searchOrders(account, { from: `${year}-01-01`, to: `${year}-12-31`, pageSize: 1 }) : null,
  ]);
  const hits: SearchHit[] = [
    ...orders.map((o) => {
      const detail = `${o.retailer.name}, ${o.orderedOnKnown ? formatDay(o.orderedOn, locale, account.today) : t("order date not given")}, ${formatMoney(o.totalMinor, o.currency, locale)}`;
      const places = [
        ...o.items.map((i) => ({ label: "Product" as const, text: i.name })),
        { label: "Order number" as const, text: o.orderNumber },
        { label: "Note" as const, text: o.notes },
        ...o.documents.map((d) => ({ label: "Document" as const, text: d.title })),
      ];
      const why = whyFound(query, [o.title, detail], places, t);
      return { kind: "order" as const, href: `/orders/${o.id}`, title: o.title, detail, why };
    }),
    ...documents.map((d) => {
      const detail = [t(DOCUMENT_LABELS[d.kind]), d.retailer].filter(Boolean).join(", ");
      const places = [
        ...d.products.map((text) => ({ label: "Belongs to" as const, text })),
        { label: "Order number" as const, text: d.orderNumber },
        { label: "Year" as const, text: (d.orderedOn ?? d.createdAt).slice(0, 4) },
      ];
      const why = whyFound(query, [d.title, detail], places, t);
      return { kind: "document" as const, href: `/documents/${d.id}`, title: d.title, detail, why };
    }),
  ];
  if (year && ofYear && ofYear.total > 0)
    hits.push({
      kind: "list",
      href: `/orders?from=${year}-01-01&to=${year}-12-31`,
      title: t("All orders from {year}", { year }),
      detail: t.count(ofYear.total, "1 order", "{n} orders"),
    });
  return hits;
}
