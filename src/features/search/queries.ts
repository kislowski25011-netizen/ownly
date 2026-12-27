import "server-only";
import type { Account } from "@/features/account/context";
import { DOCUMENT_LABELS } from "@/features/documents/kinds";
import { listDocuments } from "@/features/documents/queries";
import { searchOrders } from "@/features/orders/queries";
import { formatDay } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { SearchHit } from "./types";

const PER_GROUP = 5;

export async function findEverywhere(account: Account, query: string): Promise<SearchHit[]> {
  const [{ orders }, documents] = await Promise.all([
    searchOrders(account, { query, pageSize: PER_GROUP }),
    listDocuments(account, { query }),
  ]);
  return [
    ...orders.map((o) => ({
      kind: "order" as const,
      href: `/orders/${o.id}`,
      title: o.title,
      detail: `${o.retailer.name}, ${o.orderedOnKnown ? formatDay(o.orderedOn, account.locale, account.today) : account.t("order date not given")}, ${formatMoney(o.totalMinor, o.currency, account.locale)}`,
    })),
    ...documents.slice(0, PER_GROUP).map((d) => ({
      kind: "document" as const,
      href: `/documents/${d.id}`,
      title: d.title,
      detail: [account.t(DOCUMENT_LABELS[d.kind]), d.order?.retailer].filter(Boolean).join(", "),
    })),
  ];
}
