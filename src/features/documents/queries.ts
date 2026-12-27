import "server-only";
import type { Account } from "@/features/account/context";
import type { DocumentKind } from "./kinds";

const FIELDS =
  "id, title, kind, mime_type, size_bytes, storage_path, issued_on, extraction_status, extracted, is_sample, created_at, item:order_items (id, name), order:orders (id, order_number, retailer:retailers (name))" as const;

/** The first matches, for the search and the assistant. */
export async function listDocuments(account: Account, filters: { query?: string; kind?: DocumentKind } = {}) {
  return (await searchDocuments(account, { ...filters, pageSize: 100 })).documents;
}

/** One page of documents. The database searches all of them: their names and the purchases they belong to. */
export async function searchDocuments(
  account: Account,
  filters: { query?: string; kind?: DocumentKind; page?: number; pageSize?: number } = {},
) {
  const pageSize = filters.pageSize ?? 50;
  const page = Math.max(1, filters.page ?? 1);
  const { data: found, error } = await account.db.rpc("search_documents", {
    p_query: filters.query || undefined,
    p_kind: filters.kind,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) throw new Error(`Could not search documents (${error.code}).`);
  const total = Number(found[0]?.total_count ?? 0);
  const { data, error: loadError } = await account.db
    .from("documents")
    .select(FIELDS)
    .in(
      "id",
      found.map((f) => f.id),
    );
  if (loadError) throw new Error(`Could not load documents (${loadError.code}).`);
  const rows = new Map(data.map((d) => [d.id, d]));
  return {
    documents: found.flatMap((f) => {
      const row = rows.get(f.id);
      return row ? [toDocument(row)] : [];
    }),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
  };
}

type Row = NonNullable<Awaited<ReturnType<typeof fetchOne>>>;
async function fetchOne(account: Account, id: string) {
  const { data, error } = await account.db.from("documents").select(FIELDS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the document (${error.code}).`);
  return data;
}
const toDocument = (d: Row) => ({
  id: d.id,
  title: d.title,
  kind: d.kind as DocumentKind,
  mimeType: d.mime_type,
  sizeBytes: d.size_bytes,
  storagePath: d.storage_path,
  issuedOn: d.issued_on,
  extractionStatus: d.extraction_status,
  extracted: d.extracted,
  isSample: d.is_sample,
  createdAt: d.created_at,
  item: d.item ? { id: d.item.id, name: d.item.name } : null,
  order: d.order ? { id: d.order.id, number: d.order.order_number, retailer: d.order.retailer.name } : null,
});

export async function getDocument(account: Account, id: string) {
  const row = await fetchOne(account, id);
  return row ? toDocument(row) : null;
}

/** Purchases a document can belong to, newest first. The one it belongs to now is always among them. */
export async function listOrderChoices(account: Account, current?: string) {
  const fields =
    "id, ordered_on, ordered_on_known, retailer:retailers (name), items:order_items (id, name, position)" as const;
  const [recent, own] = await Promise.all([
    account.db
      .from("orders")
      .select(fields)
      .order("ordered_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(300),
    current ? account.db.from("orders").select(fields).eq("id", current) : { data: [], error: null },
  ]);
  if (recent.error || own.error) throw new Error("Could not load the orders to choose from.");
  const missing = own.data.filter((o) => !recent.data.some((r) => r.id === o.id));
  return [...missing, ...recent.data].map((o) => ({
    id: o.id,
    // A stand-in for an order date nobody entered is not shown as one.
    orderedOn: o.ordered_on_known ? o.ordered_on : null,
    retailer: o.retailer.name,
    items: [...o.items].sort((a, b) => a.position - b.position).map(({ id, name }) => ({ id, name })),
  }));
}

/** Whether the file is really there. The links on the page lead through /api/documents/[id]/file. */
export async function fileExists(account: Account, path: string) {
  const { data } = await account.db.storage.from("documents").exists(path);
  return data;
}

/** Running warranties by default, because those are what people look for. Ended ones on request. */
export async function warrantyList(account: Account, which: "running" | "ended", limit: number) {
  const base = account.db
    .from("warranties")
    .select("id, kind, ends_on, item:order_items (name), order:orders (id, retailer:retailers (name))", {
      count: "exact",
    });
  const { data, count, error } = await (
    which === "running"
      ? base.gte("ends_on", account.today).order("ends_on")
      : base.lt("ends_on", account.today).order("ends_on", { ascending: false })
  )
    .order("id")
    .limit(limit);
  if (error) throw new Error(`Could not load warranties (${error.code}).`);
  return {
    total: count ?? data.length,
    warranties: data.map((w) => ({
      id: w.id,
      kind: w.kind,
      endsOn: w.ends_on,
      item: w.item?.name ?? null,
      orderId: w.order.id,
      retailer: w.order.retailer.name,
    })),
  };
}

export async function listWarranties(account: Account) {
  const { data, error } = await account.db
    .from("warranties")
    .select(
      "id, kind, provider, starts_on, ends_on, notes, item:order_items (name), order:orders (id, retailer:retailers (name))",
    )
    .order("ends_on")
    .limit(300);
  if (error) throw new Error(`Could not load warranties (${error.code}).`);
  return data.map((w) => ({
    id: w.id,
    kind: w.kind,
    provider: w.provider,
    startsOn: w.starts_on,
    endsOn: w.ends_on,
    notes: w.notes,
    item: w.item?.name ?? null,
    orderId: w.order.id,
    retailer: w.order.retailer.name,
  }));
}
