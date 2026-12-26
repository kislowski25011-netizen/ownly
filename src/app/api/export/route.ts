import { requireUser } from "@/lib/supabase/server";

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
  ai_conversations: "id",
  ai_messages: "id",
  ai_usage: "id",
  audit_log: "id",
} as const;
const PAGE = 1000;

/** Everything stored about the signed-in person as JSON. Files are downloaded one by one from Documents. */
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
  return new Response(JSON.stringify(result, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="ownly-ai-export.json"',
      "Cache-Control": "no-store",
    },
  });
}
