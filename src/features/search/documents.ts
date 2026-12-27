import "server-only";
import type { Account } from "@/features/account/context";
import type { DocumentKind } from "@/features/documents/kinds";
import { readKind } from "./match";

const FIELDS =
  "id, title, kind, created_at, order:orders (id, order_number, ordered_on, retailer:retailers (name), items:order_items (name))" as const;

async function searchOnce(account: Account, query: string, kind: DocumentKind | undefined, limit: number) {
  const { data, error } = await account.db.rpc("search_documents", {
    p_query: query || undefined,
    p_kind: kind,
    p_limit: limit,
  });
  if (error) throw new Error(`Could not search documents (${error.code}).`);
  return data;
}

/** By name, by the purchase they belong to, and by kind: "Rechnung Bohrschrauber" also finds "scan.pdf" of that order. */
export async function findDocuments(
  account: Account,
  { query = "", kind, limit = 20 }: { query?: string; kind?: DocumentKind; limit?: number },
) {
  const asked = kind ? null : readKind(query);
  const [byName, byKind] = await Promise.all([
    searchOnce(account, query, kind, limit),
    asked ? searchOnce(account, asked.query, asked.kind, limit) : [],
  ]);
  const ids = [...new Set([...byName, ...byKind].map((d) => d.id))].slice(0, limit);
  if (ids.length === 0) return [];
  const { data, error } = await account.db.from("documents").select(FIELDS).in("id", ids);
  if (error) throw new Error(`Could not load documents (${error.code}).`);
  const rows = new Map(data.map((d) => [d.id, d]));
  return ids.flatMap((id) => {
    const d = rows.get(id);
    if (!d) return [];
    return {
      id: d.id,
      title: d.title,
      kind: d.kind as DocumentKind,
      createdAt: d.created_at,
      retailer: d.order?.retailer.name ?? null,
      orderNumber: d.order?.order_number ?? null,
      orderedOn: d.order?.ordered_on ?? null,
      products: d.order?.items.map((i) => i.name) ?? [],
    };
  });
}
