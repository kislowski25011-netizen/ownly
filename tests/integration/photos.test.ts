import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { addOrder, itemsOf, must, newUser, postgres } from "../support/database";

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
const path = (user: string, name = `${randomUUID()}.jpg`) => `${user}/photos/${name}`;
const pathOf = async (item: string) =>
  (await must(anna.db.from("order_items").select("photo_path").eq("id", item).single())).photo_path;

it("a product points only to a photo in its owner's folder", async () => {
  const [item] = await itemsOf(anna.db, await addOrder(anna.db));
  const set = (photo_path: string) => anna.db.from("order_items").update({ photo_path }).eq("id", item!.id);
  for (const wrong of [
    path(ben.id),
    path(anna.id, "../../x.jpg"),
    path(anna.id, "a.svg"),
    `${anna.id}/${randomUUID()}.jpg`,
  ])
    expect((await set(wrong)).error?.code, wrong).toBe("23514");
  const own = path(anna.id);
  expect((await set(own)).error).toBeNull();
  expect(await pathOf(item!.id)).toBe(own);
});

it("nobody else reads or changes the photo of a product", async () => {
  const [item] = await itemsOf(anna.db, await addOrder(anna.db));
  const own = path(anna.id);
  const file = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });
  await must(anna.db.storage.from("documents").upload(own, file));
  await must(anna.db.from("order_items").update({ photo_path: own }).eq("id", item!.id).select("id"));

  expect((await ben.db.from("order_items").select("photo_path").eq("id", item!.id)).data).toEqual([]);
  expect((await ben.db.storage.from("documents").download(own)).error).not.toBeNull();
  const change = await ben.db.from("order_items").update({ photo_path: null }).eq("id", item!.id).select("id");
  expect(change.data ?? []).toEqual([]);
  await ben.db.storage.from("documents").remove([own]);
  expect((await anna.db.storage.from("documents").download(own)).error).toBeNull();
  expect(await pathOf(item!.id)).toBe(own);
});

it("editing an order keeps the photos of its products", async () => {
  const id = await addOrder(anna.db);
  const [first, second] = await itemsOf(anna.db, id);
  const own = path(anna.id);
  await must(anna.db.from("order_items").update({ photo_path: own }).eq("id", first!.id).select("id"));
  await must(
    anna.db.rpc("save_order", {
      p_id: id,
      p_order: {
        retailer_name: "Zalando",
        status: "delivered",
        ordered_on: "2026-06-01",
        currency: "EUR",
        total_minor: 9000,
      },
      p_items: [
        { id: first!.id, name: "Blue shirt, long", quantity: 2, unit_price_minor: 2000 },
        { id: second!.id, name: "Shoes", quantity: 1, unit_price_minor: 5000 },
      ],
    } as never),
  );
  expect(await pathOf(first!.id)).toBe(own);
});

it("sorts from the lowest amount", async () => {
  for (const total_minor of [30000, 500, 12000]) await addOrder(ben.db, { total_minor });
  const found = await must(ben.db.rpc("search_orders", { p_sort: "lowest" }));
  const { data } = await ben.db.from("orders").select("id, total_minor");
  const totals = new Map(data!.map((o) => [o.id, o.total_minor]));
  expect(found.map((o) => totals.get(o.id))).toEqual([500, 12000, 30000]);
});

it("the address of a shop's picture is https and belongs to the owner alone", async () => {
  const [item] = await itemsOf(anna.db, await addOrder(anna.db));
  const set = (photo_link: string) => anna.db.from("order_items").update({ photo_link }).eq("id", item!.id);
  for (const wrong of [
    "http://pics.example.com/1",
    "file:///etc/passwd",
    `https://pics.example.com/${"x".repeat(600)}`,
  ])
    expect((await set(wrong)).error?.code, wrong).toBe("23514");
  expect((await set("https://pics.example.com/1")).error).toBeNull();
  expect((await ben.db.from("order_items").select("photo_link").eq("id", item!.id)).data).toEqual([]);
  const change = await ben.db.from("order_items").update({ photo_link: null }).eq("id", item!.id).select("id");
  expect(change.data ?? []).toEqual([]);
});
