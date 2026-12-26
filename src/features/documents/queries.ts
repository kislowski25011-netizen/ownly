import "server-only";
import type { Account } from "@/features/account/context";
import type { DocumentKind } from "./kinds";

const FIELDS =
  "id, title, kind, mime_type, size_bytes, storage_path, issued_on, extraction_status, extracted, is_sample, created_at, item:order_items (id, name), order:orders (id, order_number, retailer:retailers (name))" as const;

export async function listDocuments(account: Account, filters: { query?: string; kind?: DocumentKind } = {}) {
  let query = account.db.from("documents").select(FIELDS).order("created_at", { ascending: false }).limit(300);
  if (filters.kind) query = query.eq("kind", filters.kind);
  const { data, error } = await query;
  if (error) throw new Error(`Could not load documents (${error.code}).`);
  const needle = filters.query?.trim().toLowerCase();
  return data
    .map(toDocument)
    .filter(
      (d) => !needle || [d.title, d.order?.retailer, d.order?.number].some((v) => v?.toLowerCase().includes(needle)),
    );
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
export type DocumentRecord = ReturnType<typeof toDocument>;

export async function getDocument(account: Account, id: string) {
  const row = await fetchOne(account, id);
  return row ? toDocument(row) : null;
}

/** Files are private. Links work for two minutes and are created per view. */
export async function signedUrl(account: Account, path: string, download?: string) {
  const { data } = await account.db.storage
    .from("documents")
    .createSignedUrl(path, 120, download ? { download } : undefined);
  return data?.signedUrl ?? null;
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
export type WarrantyRecord = Awaited<ReturnType<typeof listWarranties>>[number];
