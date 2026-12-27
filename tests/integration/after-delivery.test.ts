import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Account } from "@/features/account/context";
import { currentOrders, getOrder } from "@/features/orders/queries";
import { getReturn } from "@/features/returns/queries";
import { totalSpend } from "@/features/spending/calculations";
import { loadSpendingOrders } from "@/features/spending/queries";
import { translator } from "@/i18n/translate";
import { addOrder, itemsOf, must, newUser, postgres } from "../support/database";

let pg: Client;
let anna: Awaited<ReturnType<typeof newUser>>;
let ben: Awaited<ReturnType<typeof newUser>>;
let account: Account;
beforeAll(async () => {
  [pg, anna, ben] = await Promise.all([postgres(), newUser(), newUser()]);
  account = {
    db: anna.db,
    userId: anna.id,
    email: anna.email,
    name: "Anna",
    country: "DE",
    locale: "de-DE",
    t: translator("de"),
    currency: "EUR",
    timezone: "Europe/Berlin",
    onboarded: true,
    reminderDays: 5,
    aiConsent: false,
    emailReminders: false,
    today: "2026-06-10",
  };
});
afterAll(async () => {
  await pg.query("delete from auth.users where id = any($1)", [[anna.id, ben.id]]);
  await pg.end();
});

/** 100 euros: two shirts for 25 each and shoes for 50, delivered on 4 June. */
const sendBack = async (order: string, position: number, quantity: number, expected: number) => {
  const items = await itemsOf(anna.db, order);
  const id = await must(
    anna.db.rpc("create_return", {
      p_order_id: order,
      p_items: [{ order_item_id: items[position]!.id, quantity }],
      p_expected_minor: expected,
    }),
  );
  await must(anna.db.rpc("advance_return", { p_id: id, p_status: "shipped", p_on: "2026-06-08" }));
  return id;
};
const spent = async () => totalSpend(await loadSpendingOrders(account, "2026-06-01", "2026-06-30"), monthOfJune, "EUR");
const monthOfJune = { start: "2026-06-01", end: "2026-06-30" };

describe("a purchase after it arrived", () => {
  it("knows what is left after a partial return and lets the rest go back separately", async () => {
    const id = await addOrder(anna.db);
    await sendBack(id, 0, 1, 2500);
    let order = (await getOrder(account, id))!;
    expect(order.openPieces).toBe(2);
    expect(order.items.map((i) => i.openQuantity)).toEqual([1, 1]);
    await sendBack(id, 1, 1, 5000);
    order = (await getOrder(account, id))!;
    expect(order.openPieces).toBe(1);
    expect(order.returns).toHaveLength(2);
  });
  it("counts money in parts and credits in the spending, and takes a removed credit out again", async () => {
    const before = await spent();
    const id = await addOrder(anna.db);
    const back = await sendBack(id, 1, 1, 5000);
    expect(await spent()).toBe(before + 10000);
    await must(
      anna.db.rpc("record_refund", {
        p_return_id: back,
        p_received_minor: 4000,
        p_on: "2026-06-09",
        p_rest_open: true,
      }),
    );
    expect(await spent()).toBe(before + 6000);
    const credit = await must(
      anna.db.rpc("add_credit", { p_order_id: id, p_amount_minor: 500, p_on: "2026-06-09", p_note: "Scratch" }),
    );
    expect(await spent()).toBe(before + 5500);
    // Nobody else can take it away, and the money of a return is not a credit.
    expect((await ben.db.from("refunds").delete({ count: "exact" }).eq("id", credit).is("return_id", null)).count).toBe(
      0,
    );
    expect(
      (await anna.db.from("refunds").delete({ count: "exact" }).eq("return_id", back).is("return_id", null)).count,
    ).toBe(0);
    await must(anna.db.from("refunds").delete().eq("id", credit).is("return_id", null).select("id"));
    expect(await spent()).toBe(before + 6000);
  });
  it("remembers that something is kept, and only the owner can say so", async () => {
    const id = await addOrder(anna.db);
    expect(await must(ben.db.from("orders").update({ kept_on: "2026-06-10" }).eq("id", id).select("id"))).toEqual([]);
    expect((await getOrder(account, id))!.keptOn).toBeNull();
    await must(anna.db.from("orders").update({ kept_on: "2026-06-10" }).eq("id", id).select("id"));
    expect((await currentOrders(account)).find((o) => o.id === id)!.keptOn).toBe("2026-06-10");
  });
  it("counts no return period for a private seller until the person says it was a business", async () => {
    const id = await addOrder(anna.db, { retailer_name: "Vinted" });
    const private_ = (await getOrder(account, id))!;
    expect(private_.returnWindow).toMatchObject({ state: "unknown", askSeller: true });
    expect(private_.rights).toBeNull();
    await must(anna.db.from("orders").update({ bought_from_business: true }).eq("id", id).select("id"));
    const business = (await getOrder(account, id))!;
    expect(business.returnWindow).toMatchObject({ basis: "withdrawal", deadline: "2026-06-18" });
    expect(business.rights?.endsOn).toBe("2028-06-04");
  });
  it("keeps the days on which the shop was told and asked", async () => {
    const id = await sendBack(await addOrder(anna.db), 0, 1, 2500);
    const values = { declared_on: "2026-06-06", asked_on: "2026-06-09" };
    expect(await must(ben.db.from("returns").update(values).eq("id", id).select("id"))).toEqual([]);
    await must(anna.db.from("returns").update(values).eq("id", id).select("id"));
    expect(await getReturn(account, id)).toMatchObject({
      declaredOn: "2026-06-06",
      askedOn: "2026-06-09",
      shippedOn: "2026-06-08",
    });
  });
});
