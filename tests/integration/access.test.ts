import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addOrder, anonymous, itemsOf, must, newUser, postgres, type Db } from "../support/database";

let pg: Client;
let alice: Awaited<ReturnType<typeof newUser>>;
let bob: Awaited<ReturnType<typeof newUser>>;
let order: string;
let bobOrder: string;
const PRIVATE = [
  "orders",
  "order_items",
  "shipments",
  "shipment_events",
  "returns",
  "return_items",
  "return_events",
  "refunds",
  "documents",
  "warranties",
  "budgets",
  "dismissed_notices",
  "ai_conversations",
  "ai_messages",
  "ai_usage",
  "audit_log",
  "user_preferences",
  "sent_reminders",
  "shop_messages",
  "mail_addresses",
  "mail_finds",
] as const;
const file = () => new Blob(["%PDF-1.4 test"], { type: "application/pdf" });

/** One row in every table that holds personal data. */
async function fill(db: Db, id: string) {
  const orderId = await addOrder(db, { retailer_name: "My corner shop" });
  const [item] = await itemsOf(db, orderId);
  const shipment = await must(
    db
      .from("shipments")
      .insert({ order_id: orderId, carrier: "dhl", tracking_number: "ABC12345" })
      .select("id")
      .single(),
  );
  await must(
    db
      .from("shipment_events")
      .insert({ shipment_id: shipment.id, status: "in_transit", occurred_at: "2026-06-02T10:00:00Z", source: "user" })
      .select(),
  );
  await must(
    db.rpc("create_return", {
      p_order_id: orderId,
      p_items: [{ order_item_id: item.id, quantity: 1 }],
      p_expected_minor: 2500,
    }),
  );
  await must(db.storage.from("documents").upload(`${id}/a.pdf`, file()));
  await must(
    db
      .from("documents")
      .insert({
        title: "Invoice",
        storage_path: `${id}/a.pdf`,
        mime_type: "application/pdf",
        size_bytes: 10,
        order_id: orderId,
      })
      .select(),
  );
  await must(
    db
      .from("warranties")
      .insert({ order_id: orderId, kind: "statutory", starts_on: "2026-06-04", ends_on: "2028-06-04" })
      .select(),
  );
  await must(db.from("budgets").insert({ amount_minor: 30000, currency: "EUR" }).select());
  await must(db.from("dismissed_notices").insert({ notice_key: "x" }).select());
  const chat = await must(db.from("ai_conversations").insert({ title: "Hi" }).select("id").single());
  await must(db.from("ai_messages").insert({ conversation_id: chat.id, role: "user", content: "Hi" }).select());
  await must(db.from("ai_usage").insert({ feature: "assistant", model: "m" }).select());
  await must(
    db.rpc("start_shop_message", {
      p_order_id: orderId,
      p_return_id: null as never,
      p_kind: "defect",
      p_recipient: "shop@example.com",
    }),
  );
  const code = await must(db.rpc("set_mail_address", { p_on: true }));
  expect(
    await must(
      anonymous().rpc("receive_mail", {
        p_code: code,
        p_kind: "shipping",
        p_sender: "shop@example.com",
        p_details: {},
        p_fingerprint: "a".repeat(64),
      }),
    ),
  ).toBe("stored");
  const gone = await addOrder(db);
  await db.from("orders").delete().eq("id", gone); // leaves an audit entry
  return orderId;
}

beforeAll(async () => {
  [pg, alice, bob] = await Promise.all([postgres(), newUser(), newUser()]);
  [order, bobOrder] = await Promise.all([fill(alice.db, alice.id), addOrder(bob.db)]);
  // Only the reminder job writes this one.
  await pg.query("insert into public.sent_reminders (user_id, notice_key) values ($1, 'x')", [alice.id]);
});
afterAll(async () => {
  await pg.query("delete from auth.users where id = any($1)", [[alice.id, bob.id]]);
  await pg.end();
});

describe("coverage", () => {
  it("has row level security on every public table", async () => {
    const { rows } = await pg.query(
      "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity",
    );
    expect(rows).toEqual([]);
  });
  it("keeps a new table and a new function closed until a migration opens them", async () => {
    await pg.query("begin");
    try {
      await pg.query("create table public.forgotten (id bigint generated always as identity primary key, note text)");
      await pg.query("create function public.forgotten_call() returns int language sql as 'select 1'");
      const { rows } = await pg.query(`
        select role, has_table_privilege(role, 'public.forgotten', 'select, insert, update, delete, truncate') as tables,
               has_function_privilege(role, 'public.forgotten_call()', 'execute') as functions,
               has_sequence_privilege(role, 'public.forgotten_id_seq', 'usage, select, update') as sequences
        from unnest(array['anon', 'authenticated', 'service_role']) as role`);
      expect(rows).toEqual(
        ["anon", "authenticated", "service_role"].map((role) => ({
          role,
          tables: false,
          functions: false,
          sequences: false,
        })),
      );
    } finally {
      await pg.query("rollback");
    }
  });
  it("tests every table that belongs to a user", async () => {
    const { rows } = await pg.query(
      "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'",
    );
    expect(
      rows
        .map((r) => r.table_name)
        .filter((t) => !["retailers", "spending_categories"].includes(t))
        .sort(),
    ).toEqual([...PRIVATE].sort());
  });
});

describe.each(PRIVATE)("%s", (table) => {
  it("shows the owner their rows and nobody else", async () => {
    const mine = await alice.db.from(table).select("user_id");
    expect(mine.error).toBeNull();
    expect(mine.data!.length).toBeGreaterThan(0);
    expect(mine.data!.every((r) => r.user_id === alice.id)).toBe(true);
    const theirs = await bob.db.from(table).select("user_id").eq("user_id", alice.id);
    expect(theirs.data).toEqual([]);
    const anon = await anonymous().from(table).select("user_id");
    expect(anon.error?.code).toBe("42501");
  });
  it("cannot be changed or deleted by someone else", async () => {
    const count = async () =>
      (await pg.query(`select count(*)::int as n from public.${table} where user_id = $1`, [alice.id])).rows[0].n;
    const before = await count();
    await bob.db.from(table).delete().eq("user_id", alice.id);
    await bob.db
      .from(table)
      .update({ user_id: bob.id } as never)
      .eq("user_id", alice.id);
    expect(await count()).toBe(before);
  });
});

describe("references", () => {
  it("cannot attach anything to someone else's order", async () => {
    const attempts = await Promise.all([
      bob.db.from("shipments").insert({ order_id: order, carrier: "dhl", tracking_number: "XYZ12345" }),
      bob.db
        .from("warranties")
        .insert({ order_id: order, kind: "custom", starts_on: "2026-01-01", ends_on: "2027-01-01" }),
      bob.db.from("documents").insert({
        title: "x",
        storage_path: `${bob.id}/x.pdf`,
        mime_type: "application/pdf",
        size_bytes: 1,
        order_id: order,
      }),
      bob.db.from("order_items").insert({ order_id: order, name: "x" }),
      bob.db.from("orders").insert({
        user_id: alice.id,
        retailer_id: crypto.randomUUID(),
        ordered_on: "2026-01-01",
        currency: "EUR",
        total_minor: 1,
      }),
      bob.db.rpc("create_return", { p_order_id: order, p_items: [], p_expected_minor: 1 }),
      bob.db.rpc("save_order", {
        p_order: {
          retailer_name: "Zalando",
          status: "ordered",
          ordered_on: "2026-01-01",
          currency: "EUR",
          total_minor: 1,
        },
        p_items: [{ name: "x", quantity: 1, unit_price_minor: 1 }],
        p_id: order,
      }),
    ]);
    expect(attempts.every((a) => a.error)).toBe(true);
  });
  it("cannot use someone else's private shop, nor see it", async () => {
    const shop = await must(alice.db.from("retailers").select("id").eq("name", "My corner shop").single());
    expect((await bob.db.from("retailers").select("id").eq("name", "My corner shop")).data).toEqual([]);
    expect((await bob.db.from("orders").update({ retailer_id: shop.id }).eq("id", bobOrder)).error?.code).toBe("23503");
  });
  it("cannot change shared shops or categories", async () => {
    await alice.db.from("retailers").update({ return_window_days: 999 }).eq("name", "Zalando");
    await alice.db.from("spending_categories").delete().eq("slug", "fashion");
    expect(
      (await alice.db.from("retailers").select("return_window_days").eq("name", "Zalando").is("user_id", null).single())
        .data?.return_window_days,
    ).toBe(30);
    expect((await alice.db.from("spending_categories").select("id").eq("slug", "fashion")).data).toHaveLength(1);
  });
  it("can read the shops' longer periods but not change them", async () => {
    const [period] = await must(alice.db.from("retailer_special_periods").select("*").limit(1));
    expect(period).toBeDefined();
    const copy = { ...period!, id: crypto.randomUUID(), from_on: "2026-01-01" };
    const attempts = await Promise.all([
      alice.db.from("retailer_special_periods").insert(copy),
      alice.db.from("retailer_special_periods").update({ until_on: "2030-01-01" }).eq("id", period!.id),
      alice.db.from("retailer_special_periods").delete().eq("id", period!.id),
      anonymous().from("retailer_special_periods").delete().eq("id", period!.id),
    ]);
    expect(attempts.map((a) => a.error?.code)).toEqual(["42501", "42501", "42501", "42501"]);
  });
  it("searches only the caller's orders", async () => {
    const found = await must(bob.db.rpc("search_orders", { p_query: "corner" }));
    expect(found).toEqual([]);
    expect(await must(alice.db.rpc("search_orders", { p_query: "corner" }))).toHaveLength(1);
  });
});

describe("files", () => {
  it("stay with their owner", async () => {
    const path = `${alice.id}/a.pdf`;
    expect((await alice.db.storage.from("documents").download(path)).error).toBeNull();
    expect((await bob.db.storage.from("documents").download(path)).error).not.toBeNull();
    expect((await bob.db.storage.from("documents").createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await anonymous().storage.from("documents").download(path)).error).not.toBeNull();
    expect((await bob.db.storage.from("documents").list(alice.id)).data).toEqual([]);
    await bob.db.storage.from("documents").remove([path]);
    expect((await alice.db.storage.from("documents").download(path)).error).toBeNull();
  });
  it("can only be stored in the own folder and as an allowed type", async () => {
    expect((await bob.db.storage.from("documents").upload(`${alice.id}/b.pdf`, file())).error).not.toBeNull();
    expect(
      (await bob.db.storage.from("documents").upload(`${bob.id}/b.html`, new Blob(["<script>"], { type: "text/html" })))
        .error,
    ).not.toBeNull();
  });
});

describe("people outside", () => {
  it("see the shared shops and their longer periods, never a person's own shop", async () => {
    const shops = await must(anonymous().from("retailers").select("name, user_id"));
    expect(shops.length).toBeGreaterThan(30);
    expect(shops.every((s) => s.user_id === null)).toBe(true);
    expect((await anonymous().from("retailers").select("created_at")).error?.code).toBe("42501");
    expect((await anonymous().from("retailers").insert({ name: "x" })).error?.code).toBe("42501");
    expect((await must(anonymous().from("retailer_special_periods").select("id"))).length).toBeGreaterThan(0);
  });
  it("cannot call account functions", async () => {
    const db = anonymous();
    for (const call of [
      db.rpc("delete_my_account"),
      db.rpc("consume_rate_limit", { p_bucket: "export" }),
      db.rpc("search_orders", {}),
    ])
      expect((await call).error).not.toBeNull();
  });
  it("can join the waitlist but never read it", async () => {
    const email = `Wait-${Date.now()}@Example.com`;
    for (let attempt = 0; attempt < 2; attempt++)
      expect((await anonymous().rpc("join_waitlist", { p_email: email })).error).toBeNull();
    expect((await anonymous().from("waitlist").select("*")).error).not.toBeNull();
    expect((await alice.db.from("waitlist").select("*")).error).not.toBeNull();
    const { rowCount } = await pg.query("delete from public.waitlist where email = $1", [email.toLowerCase()]);
    expect(rowCount).toBe(1);
    expect((await anonymous().rpc("join_waitlist", { p_email: "not an email" })).error).not.toBeNull();
  });
});
