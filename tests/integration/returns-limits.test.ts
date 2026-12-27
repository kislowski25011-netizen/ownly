import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addOrder, itemsOf, must, newUser, orderInput, postgres, twoItems } from "../support/database";

let pg: Client;
let anna: Awaited<ReturnType<typeof newUser>>;
let ben: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => {
  [pg, anna, ben] = await Promise.all([postgres(), newUser(), newUser()]);
});
afterAll(async () => {
  await pg.query("delete from auth.users where id = any($1)", [[anna.id, ben.id]]);
  await pg.end();
});

const startReturn = async (order: string, position: number, quantity: number, expected = 2500) => {
  const items = await itemsOf(anna.db, order);
  return must(
    anna.db.rpc("create_return", {
      p_order_id: order,
      p_items: [{ order_item_id: items[position]!.id, quantity }],
      p_expected_minor: expected,
    }),
  );
};
const step = (id: string, status: string, on: string, received?: number) =>
  anna.db.rpc("advance_return", { p_id: id, p_status: status, p_on: on, p_received_minor: received });
const refundOf = (id: string) =>
  must(anna.db.from("refunds").select("status, received_minor, received_on").eq("return_id", id).single());
const statusOf = async (id: string) =>
  (await must(anna.db.from("returns").select("status").eq("id", id).single())).status;

describe("money that arrives in parts", () => {
  it("keeps waiting for the rest and counts what is there", async () => {
    const id = await startReturn(await addOrder(anna.db), 0, 1);
    await must(step(id, "shipped", "2026-06-10"));
    await must(
      anna.db.rpc("record_refund", { p_return_id: id, p_received_minor: 1700, p_on: "2026-06-20", p_rest_open: true }),
    );
    expect(await statusOf(id)).toBe("refund_pending");
    expect(await refundOf(id)).toEqual({ status: "pending", received_minor: 1700, received_on: "2026-06-20" });
    await must(
      anna.db.rpc("record_refund", { p_return_id: id, p_received_minor: 2500, p_on: "2026-06-25", p_rest_open: false }),
    );
    expect(await statusOf(id)).toBe("refunded");
    expect((await refundOf(id)).status).toBe("received");
  });
  it("can be corrected after it was finished", async () => {
    const id = await startReturn(await addOrder(anna.db), 0, 1);
    await must(step(id, "shipped", "2026-06-10"));
    await must(step(id, "refunded", "2026-06-20", 2500));
    await must(
      anna.db.rpc("record_refund", { p_return_id: id, p_received_minor: 2000, p_on: "2026-06-20", p_rest_open: true }),
    );
    expect(await statusOf(id)).toBe("refund_pending");
  });
  it("stays counted when the return is closed", async () => {
    const id = await startReturn(await addOrder(anna.db), 0, 1);
    await must(step(id, "shipped", "2026-06-10"));
    await must(
      anna.db.rpc("record_refund", { p_return_id: id, p_received_minor: 1700, p_on: "2026-06-20", p_rest_open: true }),
    );
    await must(step(id, "closed", "2026-07-01"));
    expect(await refundOf(id)).toMatchObject({ status: "received", received_minor: 1700 });
  });
  it("cannot be recorded on someone else's return", async () => {
    const id = await startReturn(await addOrder(anna.db), 0, 1);
    await must(step(id, "shipped", "2026-06-10"));
    const { error } = await ben.db.rpc("record_refund", {
      p_return_id: id,
      p_received_minor: 1,
      p_on: "2026-06-20",
      p_rest_open: false,
    });
    expect(error?.code).toBe("P0002");
    expect(await statusOf(id)).toBe("shipped");
  });
});

describe("returns", () => {
  it("remember the day each step happened", async () => {
    const id = await startReturn(await addOrder(anna.db), 0, 1);
    await must(step(id, "shipped", "2026-06-10"));
    await must(step(id, "received", "2026-06-13"));
    const events = await must(
      anna.db.from("return_events").select("to_status, happened_on").eq("return_id", id).order("id"),
    );
    expect(events).toEqual([
      { to_status: "initiated", happened_on: null },
      { to_status: "shipped", happened_on: "2026-06-10" },
      { to_status: "received", happened_on: "2026-06-13" },
    ]);
    expect((await must(anna.db.from("returns").select("received_on").eq("id", id).single())).received_on).toBe(
      "2026-06-13",
    );
  });
  it("cannot take the same piece back twice through a rejected return", async () => {
    const order = await addOrder(anna.db);
    const first = await startReturn(order, 1, 1, 5000);
    await must(step(first, "shipped", "2026-06-10"));
    await must(step(first, "rejected", "2026-06-15"));
    await startReturn(order, 1, 1, 5000);
    expect((await step(first, "refund_pending", "2026-06-20")).error?.code).toBe("P0001");
  });
});

describe("money without a return", () => {
  it("belongs to an own order and its currency", async () => {
    const order = await addOrder(anna.db, { currency: "CHF" });
    const id = await must(
      anna.db.rpc("add_credit", { p_order_id: order, p_amount_minor: 1000, p_on: "2026-06-20", p_note: "Scratch" }),
    );
    expect(
      await must(anna.db.from("refunds").select("currency, received_minor, note, return_id").eq("id", id).single()),
    ).toEqual({
      currency: "CHF",
      received_minor: 1000,
      note: "Scratch",
      return_id: null,
    });
    // Saved again after a lost answer: still one credit. The same number from someone else changes nothing.
    const again = {
      p_order_id: order,
      p_amount_minor: 700,
      p_on: "2026-06-21",
      p_request_id: "7f1c3d1e-2f4b-4c55-9a01-3a4f5e6d7c8b",
    };
    expect(await must(anna.db.rpc("add_credit", again))).toBe(await must(anna.db.rpc("add_credit", again)));
    expect((await ben.db.rpc("add_credit", again)).error?.code).toBe("P0002");
    const foreign = await ben.db.rpc("add_credit", { p_order_id: order, p_amount_minor: 1000, p_on: "2026-06-20" });
    expect(foreign.error?.code).toBe("P0002");
    const nothing = await anna.db.rpc("add_credit", { p_order_id: order, p_amount_minor: 0, p_on: "2026-06-20" });
    expect(nothing.error?.code).toBe("22023");
  });
});

describe("saving an order", () => {
  it("twice with the same form makes one order", async () => {
    const request_id = crypto.randomUUID();
    const save = () => anna.db.rpc("save_order", { p_order: orderInput({ request_id }), p_items: twoItems });
    const [a, b] = await Promise.all([save(), save()]);
    const c = await save();
    expect(a.error ?? b.error ?? c.error).toBeNull();
    expect(new Set([a.data, b.data, c.data]).size).toBe(1);
    expect(await itemsOf(anna.db, a.data!)).toHaveLength(2);
  });
  it("does not overwrite a newer change from another tab", async () => {
    const id = await addOrder(anna.db);
    const { updated_at } = await must(anna.db.from("orders").select("updated_at").eq("id", id).single());
    const save = (notes: string) =>
      anna.db.rpc("save_order", { p_order: orderInput({ notes, updated_at }), p_items: twoItems, p_id: id });
    expect((await save("first")).error).toBeNull();
    expect((await save("second")).error?.code).toBe("P0001");
    expect((await must(anna.db.from("orders").select("notes").eq("id", id).single())).notes).toBe("first");
  });
});

describe("search", () => {
  it("finds words in any order, the year and documents of a purchase", async () => {
    const order = await addOrder(
      anna.db,
      { retailer_name: "Werkhalle", ordered_on: "2025-11-01", delivered_on: "2025-11-04" },
      [{ name: "Cordless drill 18V", quantity: 1, unit_price_minor: 9900 }],
    );
    await must(
      anna.db
        .from("documents")
        .insert({
          title: "scan_0042",
          storage_path: `${anna.id}/scan.pdf`,
          mime_type: "application/pdf",
          size_bytes: 10,
          order_id: order,
        })
        .select("id"),
    );
    const orders = async (q: string) => (await must(anna.db.rpc("search_orders", { p_query: q }))).map((r) => r.id);
    expect(await orders("drill werkhalle")).toEqual([order]);
    expect(await orders("drill 2025")).toEqual([order]);
    expect(await orders("scan_0042")).toEqual([order]);
    expect(await orders("drill 2024")).toEqual([]);
    expect(await orders("100%")).toEqual([]);
    expect(await must(anna.db.rpc("search_documents", { p_query: "drill 2025" }))).toHaveLength(1);
    expect(await must(ben.db.rpc("search_documents", { p_query: "drill" }))).toEqual([]);
  });
});

describe("limits per account", () => {
  it("stop one person from filling a table", async () => {
    const budget = (n: number) => {
      const day = new Date(Date.UTC(2000, 0, n)).toISOString().slice(0, 10);
      return { label: `b${n}`, starts_on: day, ends_on: day, amount_minor: 1, currency: "EUR" };
    };
    const rows = (count: number, from: number) => Array.from({ length: count }, (_, i) => budget(from + i));
    expect((await ben.db.from("budgets").insert(rows(300, 1))).error).toBeNull();
    expect((await ben.db.from("budgets").insert(rows(1, 301))).error?.code).toBe("P0001");
    expect((await anna.db.from("budgets").insert(rows(1, 1))).error).toBeNull();
  });
  it("leave no counter behind when the account goes", async () => {
    const carl = await newUser();
    await must(carl.db.rpc("consume_rate_limit", { p_bucket: "export" }));
    expect((await carl.db.rpc("delete_my_account")).error).toBeNull();
    const { rows } = await pg.query("select count(*)::int as n from private.rate_limits where subject = $1", [carl.id]);
    expect(rows[0].n).toBe(0);
  });
});
