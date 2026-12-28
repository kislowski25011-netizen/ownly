import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addOrder, anonymous, must, newUser, postgres, type Db } from "../support/database";

let pg: Client;
let alice: Awaited<ReturnType<typeof newUser>>;
let bob: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => {
  [pg, alice, bob] = await Promise.all([postgres(), newUser(), newUser()]);
});
afterAll(async () => {
  // Only its own counter of the service: the one for AI calls is in use by another file at the same time.
  await pg.query("delete from private.rate_limits where bucket = 'mail_day' and subject = any($1)", [
    [alice.id, bob.id, "service"],
  ]);
  await pg.query("delete from auth.users where id = any($1)", [[alice.id, bob.id]]);
  await pg.end();
});
const start = (db: Db, order: string, kind = "missing") =>
  db.rpc("start_shop_message", {
    p_order_id: order,
    p_return_id: null as never,
    p_kind: kind,
    p_recipient: "shop@example.com",
  });
const statusOf = async (id: string) =>
  (await pg.query("select status from public.shop_messages where id = $1", [id])).rows[0].status;

describe("messages to shops", () => {
  it("are noted once, also after a double click", async () => {
    const order = await addOrder(alice.db);
    const both = await Promise.all([start(alice.db, order), start(alice.db, order)]);
    expect(both.filter((r) => r.data)).toHaveLength(1);
    expect(both.find((r) => r.error)!.error!.message).toBe("you sent this message a moment ago");
    const id = both.find((r) => r.data)!.data!;
    await must(alice.db.rpc("finish_shop_message", { p_id: id, p_sent: true }).then((r) => ({ ...r, data: true })));
    expect(await statusOf(id)).toBe("sent");
  });
  it("can be tried again after a failure", async () => {
    const order = await addOrder(alice.db);
    const first = await must(start(alice.db, order));
    await alice.db.rpc("finish_shop_message", { p_id: first, p_sent: false });
    expect((await start(alice.db, order)).error).toBeNull();
  });
  it("never leave for sample data", async () => {
    const order = await addOrder(alice.db, { is_sample: true });
    expect((await start(alice.db, order)).error?.message).toContain("sample data");
  });
  it("cannot be started or finished for somebody else", async () => {
    const order = await addOrder(alice.db);
    expect((await start(bob.db, order)).error?.code).toBe("P0002");
    expect((await start(anonymous(), order)).error?.code).toBe("42501");
    const id = await must(start(alice.db, order));
    await bob.db.rpc("finish_shop_message", { p_id: id, p_sent: true });
    expect(await statusOf(id)).toBe("sending");
  });
  it("cannot be written or removed past the functions", async () => {
    const order = await addOrder(alice.db);
    const row = { order_id: order, kind: "missing", recipient: "shop@example.com" };
    expect((await alice.db.from("shop_messages").insert(row)).error?.code).toBe("42501");
    expect((await alice.db.from("shop_messages").delete().eq("user_id", alice.id)).error?.code).toBe("42501");
  });
  it("stop after ten a day, also when orders are deleted in between", async () => {
    for (let i = 0; i < 10; i++) {
      const order = await addOrder(bob.db);
      expect((await start(bob.db, order)).error).toBeNull();
      await bob.db.from("orders").delete().eq("id", order);
    }
    expect((await start(bob.db, await addOrder(bob.db))).error?.message).toBe("you can send ten messages a day");
  });
});

it("known shops have an address with its source and the day it was read", async () => {
  const { rows } = await pg.query(
    "select name, contact_url, contact_checked_on from public.retailers where user_id is null and coalesce(contact_email, withdrawal_email) is not null",
  );
  expect(rows).toHaveLength(19);
  expect(rows.every((r) => r.contact_url && r.contact_checked_on)).toBe(true);
});
