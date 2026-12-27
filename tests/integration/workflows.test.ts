import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RETURN_STATUSES, RETURN_TRANSITIONS } from "@/features/returns/lifecycle";
import { addOrder, itemsOf, must, newUser, orderInput, postgres, twoItems } from "../support/database";

let pg: Client;
let user: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => {
  [pg, user] = await Promise.all([postgres(), newUser()]);
});
afterAll(async () => {
  await pg.query("delete from auth.users where id = $1", [user.id]);
  await pg.end();
});

const startReturn = (orderId: string, items: { order_item_id: string; quantity: number }[], expected = 2500) =>
  user.db.rpc("create_return", { p_order_id: orderId, p_items: items, p_expected_minor: expected });

it("agrees with the app about every return transition", async () => {
  const { rows } = await pg.query(
    "select f, t, public.return_transition_allowed(f, t) as ok from unnest($1::text[]) f cross join unnest($1::text[]) t",
    [[...RETURN_STATUSES]],
  );
  expect(rows).toHaveLength(49);
  for (const { f, t, ok } of rows)
    expect(`${f} ${t} ${ok}`).toBe(`${f} ${t} ${RETURN_TRANSITIONS[f as keyof typeof RETURN_TRANSITIONS].includes(t)}`);
});

describe("orders", () => {
  it("creates a profile with German defaults at signup", async () => {
    expect(await must(user.db.from("profiles").select("country, currency, onboarded_at").single())).toEqual({
      country: "DE",
      currency: "EUR",
      onboarded_at: null,
    });
  });
  it("saves an order with its items and reuses a known shop whatever the spelling", async () => {
    const id = await addOrder(user.db, { retailer_name: " zalando " });
    const row = await must(
      user.db.from("orders").select("total_minor, retailer:retailers (name, user_id)").eq("id", id).single(),
    );
    expect(row).toEqual({ total_minor: 10000, retailer: { name: "Zalando", user_id: null } });
    expect((await itemsOf(user.db, id)).map((i) => i.name)).toEqual(["Blue shirt", "Shoes"]);
  });
  it("saves nothing when one item is invalid", async () => {
    const before = await must(user.db.from("orders").select("id"));
    const { error } = await user.db.rpc("save_order", {
      p_order: orderInput(),
      p_items: [twoItems[0], { name: "Bad", quantity: 0, unit_price_minor: 1 }],
    });
    expect(error).not.toBeNull();
    expect(await must(user.db.from("orders").select("id"))).toHaveLength(before.length);
  });
  it("refuses impossible amounts and dates", async () => {
    for (const bad of [{ total_minor: -1 }, { currency: "euro" }, { status: "lost" }, { delivered_on: "2026-05-01" }])
      expect((await user.db.rpc("save_order", { p_order: orderInput(bad), p_items: twoItems })).error).not.toBeNull();
  });
  it("edits items in place, adds and removes them", async () => {
    const id = await addOrder(user.db);
    const [first] = await itemsOf(user.db, id);
    await must(
      user.db.rpc("save_order", {
        p_id: id,
        p_order: orderInput({ total_minor: 1 }),
        p_items: [
          { name: "New", quantity: 1, unit_price_minor: 1 },
          { id: first.id, name: "Renamed", quantity: 3, unit_price_minor: 5 },
        ],
      }),
    );
    const items = await itemsOf(user.db, id);
    expect(items.map((i) => [i.name, i.quantity])).toEqual([
      ["New", 1],
      ["Renamed", 3],
    ]);
    expect(items[1].id).toBe(first.id);
  });
  it("treats search text literally", async () => {
    await addOrder(user.db, { order_number: "100%_A" });
    expect(await must(user.db.rpc("search_orders", { p_query: "100%_A" }))).toHaveLength(1);
    expect(await must(user.db.rpc("search_orders", { p_query: "%%%" }))).toEqual([]);
    expect((await must(user.db.rpc("search_orders", { p_query: "SHOES" }))).length).toBeGreaterThan(0);
  });
});

describe("returns", () => {
  it("runs the whole way to a refund and records each step", async () => {
    const order = await addOrder(user.db);
    const [shirt] = await itemsOf(user.db, order);
    const id = await must(startReturn(order, [{ order_item_id: shirt.id, quantity: 1 }]));
    await must(
      user.db
        .rpc("advance_return", {
          p_id: id,
          p_status: "shipped",
          p_on: "2026-06-10",
          p_carrier: "DHL",
          p_tracking_number: "RET12345",
        })
        .select(),
    );
    const jump = await user.db.rpc("advance_return", { p_id: id, p_status: "initiated", p_on: "2026-06-10" });
    expect(jump.error?.code).toBe("P0001");
    await user.db.rpc("advance_return", { p_id: id, p_status: "refunded", p_on: "2026-06-20", p_received_minor: 2000 });
    const row = await must(
      user.db
        .from("returns")
        .select(
          "status, shipped_on, tracking_number, refund:refunds (status, received_minor, received_on), events:return_events (to_status)",
        )
        .eq("id", id)
        .order("created_at", { referencedTable: "events" })
        .single(),
    );
    expect(row).toMatchObject({
      status: "refunded",
      shipped_on: "2026-06-10",
      tracking_number: "RET12345",
      refund: [{ status: "received", received_minor: 2000, received_on: "2026-06-20" }],
    });
    expect(row.events.map((e) => e.to_status)).toEqual(["initiated", "shipped", "refunded"]);
  });
  it("cannot skip the rules with a direct update or invent history", async () => {
    const order = await addOrder(user.db);
    const [shirt] = await itemsOf(user.db, order);
    const id = await must(startReturn(order, [{ order_item_id: shirt.id, quantity: 1 }]));
    expect((await user.db.from("returns").update({ status: "refunded" }).eq("id", id)).error?.code).toBe("P0001");
    expect(
      (await user.db.from("return_events").insert({ user_id: user.id, return_id: id, to_status: "refunded" })).error
        ?.code,
    ).toBe("42501");
  });
  it("never returns more than was bought, across several returns", async () => {
    const order = await addOrder(user.db);
    const [shirt] = await itemsOf(user.db, order);
    const first = await must(startReturn(order, [{ order_item_id: shirt.id, quantity: 1 }]));
    expect((await startReturn(order, [{ order_item_id: shirt.id, quantity: 2 }])).error?.code).toBe("P0001");
    await user.db.rpc("advance_return", { p_id: first, p_status: "closed", p_on: "2026-06-10" });
    expect((await startReturn(order, [{ order_item_id: shirt.id, quantity: 2 }])).error).toBeNull();
  });
  it("fixes the currency once money is expected back", async () => {
    const order = await addOrder(user.db);
    const [shirt] = await itemsOf(user.db, order);
    const change = () => user.db.from("orders").update({ currency: "CHF" }).eq("id", order);
    expect((await change()).error).toBeNull();
    await must(startReturn(order, [{ order_item_id: shirt.id, quantity: 1 }]));
    expect((await user.db.from("orders").update({ currency: "EUR" }).eq("id", order)).error?.code).toBe("P0001");
  });
  it("does not mix products of two orders", async () => {
    const [a, b] = await Promise.all([addOrder(user.db), addOrder(user.db)]);
    const [other] = await itemsOf(user.db, b);
    expect((await startReturn(a, [{ order_item_id: other.id, quantity: 1 }])).error).not.toBeNull();
  });
  it("keeps a returned item when the order is edited, also its quantity", async () => {
    const order = await addOrder(user.db);
    const [shirt, shoes] = await itemsOf(user.db, order);
    await must(startReturn(order, [{ order_item_id: shirt.id, quantity: 2 }]));
    const edit = (items: object[]) =>
      user.db.rpc("save_order", { p_id: order, p_order: orderInput(), p_items: items as never });
    expect((await edit([{ id: shoes.id, name: "Shoes", quantity: 1, unit_price_minor: 5000 }])).error?.code).toBe(
      "P0001",
    );
    expect((await edit([{ id: shirt.id, name: "Blue shirt", quantity: 1, unit_price_minor: 2500 }])).error?.code).toBe(
      "P0001",
    );
  });
});

describe("documents", () => {
  it("stay when their order is deleted, and lose the product link with it", async () => {
    const order = await addOrder(user.db);
    const [shirt] = await itemsOf(user.db, order);
    const doc = await must(
      user.db
        .from("documents")
        .insert({
          title: "Manual",
          storage_path: `${user.id}/m.pdf`,
          mime_type: "application/pdf",
          size_bytes: 1,
          order_id: order,
          order_item_id: shirt.id,
        })
        .select("id")
        .single(),
    );
    expect((await user.db.from("orders").delete().eq("id", order)).error).toBeNull();
    expect(await must(user.db.from("documents").select("order_id, order_item_id").eq("id", doc.id).single())).toEqual({
      order_id: null,
      order_item_id: null,
    });
  });
  it("cannot point at another user's file", async () => {
    expect(
      (
        await user.db.from("documents").insert({
          title: "x",
          storage_path: `${crypto.randomUUID()}/x.pdf`,
          mime_type: "application/pdf",
          size_bytes: 1,
        })
      ).error?.code,
    ).toBe("23514");
  });
});

describe("limits", () => {
  it("stops after the hourly maximum and rejects unknown buckets", async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 11; i++)
      results.push((await user.db.rpc("consume_rate_limit", { p_bucket: "export" })).data as boolean);
    expect(results).toEqual([...Array(10).fill(true), false]);
    expect((await user.db.rpc("consume_rate_limit", { p_bucket: "anything" })).data).toBe(false);
  });
  it("allows one monthly budget and one budget per period", async () => {
    const budget = { amount_minor: 100, currency: "EUR" };
    const period = { ...budget, label: "Ramadan", starts_on: "2027-02-08", ends_on: "2027-03-09" };
    expect((await user.db.from("budgets").insert([budget, period])).error).toBeNull();
    expect((await user.db.from("budgets").insert(budget)).error?.code).toBe("23505");
    expect((await user.db.from("budgets").insert(period)).error?.code).toBe("23505");
    expect(
      (await user.db.from("budgets").insert({ ...period, starts_on: "2027-04-01", ends_on: "2027-03-01" })).error?.code,
    ).toBe("23514");
  });
});

it("deletes every row of an account", async () => {
  const leaver = await newUser();
  await addOrder(leaver.db, { retailer_name: "Only mine" });
  await must(leaver.db.from("budgets").insert({ amount_minor: 1, currency: "EUR" }).select());
  expect((await leaver.db.rpc("delete_my_account")).error).toBeNull();
  const { rows: tables } = await pg.query(
    "select table_name from information_schema.columns where table_schema = 'public' and column_name = 'user_id'",
  );
  for (const { table_name } of tables)
    expect((await pg.query(`select 1 from public.${table_name} where user_id = $1`, [leaver.id])).rowCount).toBe(0);
  expect((await pg.query("select 1 from auth.users where id = $1", [leaver.id])).rowCount).toBe(0);
});
