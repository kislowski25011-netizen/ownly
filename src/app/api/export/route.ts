import { archiveNames, photoName, zipStream, type ArchiveEntry } from "@/features/export/archive";
import { exportItem, exportOrder } from "@/features/export/records";
import { requireUser } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export const maxDuration = 300;

// Every table with a column that gives a stable order, so paging never skips a row.
const TABLES = {
  orders: "id",
  order_items: "id",
  shipments: "id",
  shipment_events: "id",
  returns: "id",
  return_items: "return_id,order_item_id",
  return_events: "id",
  refunds: "id",
  documents: "id",
  warranties: "id",
  budgets: "id",
  dismissed_notices: "notice_key",
  sent_reminders: "notice_key",
  shop_messages: "id",
  mail_addresses: "user_id",
  mail_finds: "id",
  ai_conversations: "id",
  ai_messages: "id",
  ai_usage: "id",
  audit_log: "id",
} as const;
const PAGE = 1000;
/** The zip format we write ends at 4 GB. */
const MAX_FILE_BYTES = 3_800_000_000;

/** Everything stored about the signed-in person: the records as JSON and the uploaded files, in one zip. */
export async function GET() {
  const { user, db } = await requireUser();
  const { data: allowed } = await db.rpc("consume_rate_limit", { p_bucket: "export" });
  if (!allowed) return Response.json({ error: "Too many exports in the last hour." }, { status: 429 });

  const result: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email },
  };
  const own = await Promise.all([
    db.from("profiles").select("*"),
    db.from("user_preferences").select("*"),
    db.from("retailers").select("*").eq("user_id", user.id),
    db.from("spending_categories").select("*").eq("user_id", user.id),
  ]);
  if (own.some((r) => r.error))
    return Response.json({ error: "The export could not be created. Try again." }, { status: 500 });
  [result.profile, result.preferences, result.own_shops, result.own_categories] = own.map((r) => r.data);

  for (const [table, key] of Object.entries(TABLES) as [keyof typeof TABLES, string][]) {
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      let query = db
        .from(table)
        .select("*")
        .range(from, from + PAGE - 1);
      for (const column of key.split(",")) query = query.order(column);
      const { data, error } = await query;
      if (error) return Response.json({ error: "The export could not be created. Try again." }, { status: 500 });
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    result[table] = rows;
  }
  result.orders = (result.orders as Tables<"orders">[]).map(exportOrder);
  result.order_items = (result.order_items as Tables<"order_items">[]).map(exportItem);
  const documents = result.documents as Tables<"documents">[];
  const names = archiveNames(documents);
  const now = new Date();

  async function* entries(): AsyncGenerator<ArchiveEntry> {
    const text = (value: string) => new TextEncoder().encode(value);
    const missing: string[] = [];
    let bytes = 0;
    for (const document of documents) {
      const name = names.get(document.id)!;
      bytes += document.size_bytes;
      const { data } =
        bytes > MAX_FILE_BYTES ? { data: null } : await db.storage.from("documents").download(document.storage_path);
      // One lost file must not cost the person all the others.
      if (data) yield { name, data: new Uint8Array(await data.arrayBuffer()), at: new Date(document.created_at) };
      else missing.push(name);
    }
    for (const item of result.order_items as Tables<"order_items">[]) {
      if (!item.photo_path) continue;
      const name = photoName(item.photo_path);
      const { data } = await db.storage.from("documents").download(item.photo_path);
      if (data) yield { name, data: new Uint8Array(await data.arrayBuffer()), at: now };
      else missing.push(name);
    }
    if (missing.length > 0) {
      const note = "These files could not be added. Try again or download them from Documents.";
      yield { name: "missing-files.txt", data: text([note, "", ...missing].join("\r\n")), at: now };
    }
    const records = { ...result, documents: documents.map((d) => ({ ...d, file: names.get(d.id) })) };
    yield { name: "records.json", data: text(JSON.stringify(records, null, 2)), at: now };
  }

  return new Response(zipStream(entries()), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="ownly-ai-export-${now.toISOString().slice(0, 10)}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
