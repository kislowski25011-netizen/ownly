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
  await pg.query("delete from private.rate_limits where subject = any($1)", [[alice.id, bob.id]]);
  await pg.query("delete from auth.users where id = any($1)", [[alice.id, bob.id]]);
  await pg.end();
});
let n = 0;
const send = (code: string, change: Record<string, unknown> = {}, db: Db = anonymous()) =>
  db.rpc("receive_mail", {
    p_code: code,
    p_kind: "order",
    p_sender: "shop@example.com",
    p_details: { orderNumber: `N-${n}` },
    p_fingerprint: (n++).toString(16).padStart(64, "0"),
    ...change,
  } as never);
const address = (db: Db, on = true) => must(db.rpc("set_mail_address", { p_on: on }));
const count = async (id: string) =>
  (await pg.query("select count(*)::int as n from public.mail_finds where user_id = $1", [id])).rows[0].n;

describe("orders from emails", () => {
  it("reach the person behind the address and nobody else", async () => {
    const [a, b] = await Promise.all([address(alice.db), address(bob.db)]);
    expect(a).toMatch(/^[0-9a-f]{24}$/);
    expect(a).not.toBe(b);
    expect(await must(send(a))).toBe("stored");
    expect(await must(alice.db.from("mail_finds").select("id"))).toHaveLength(1);
    expect((await bob.db.from("mail_finds").select("id")).data).toEqual([]);
    expect((await bob.db.from("mail_addresses").select("code").eq("user_id", alice.id)).data).toEqual([]);
  });
  it("are kept once, also when the same mail comes twice", async () => {
    const code = await address(alice.db);
    const same = { p_fingerprint: "f".repeat(64) };
    expect(await must(send(code, same))).toBe("stored");
    expect(await must(send(code, same))).toBe("known");
  });
  it("are left out when the order is there already, but not because of sample data", async () => {
    const code = await address(alice.db);
    await addOrder(alice.db, { order_number: "AB-12345" });
    await addOrder(alice.db, { order_number: "SAMPLE-1", is_sample: true });
    expect(await must(send(code, { p_details: { orderNumber: "ab-12345" } }))).toBe("known");
    expect(await must(send(code, { p_details: { orderNumber: "SAMPLE-1" } }))).toBe("stored");
    // Someone else's order says nothing about hers.
    expect(await must(send(await address(bob.db), { p_details: { orderNumber: "AB-12345" } }))).toBe("stored");
  });
  it("note the time of a dropped mail and nothing else", async () => {
    const code = await address(bob.db);
    const before = await count(bob.id);
    expect(await must(send(code, { p_kind: null, p_sender: null, p_details: {} }))).toBe("dropped");
    expect(await count(bob.id)).toBe(before);
    expect((await must(bob.db.from("mail_addresses").select("last_mail_at").single())).last_mail_at).not.toBeNull();
  });
  it("end with the address: a new one replaces the old, switching off closes both", async () => {
    const old = await address(alice.db);
    const fresh = await address(alice.db);
    expect(await must(send(old))).toBe("unknown");
    expect(await must(send(fresh))).toBe("stored");
    await alice.db.rpc("set_mail_address", { p_on: false });
    expect(await must(send(fresh))).toBe("unknown");
  });
  it("can be removed by their owner only, and written by nobody directly", async () => {
    const code = await address(alice.db);
    await must(send(code));
    const [row] = await must(alice.db.from("mail_finds").select("id"));
    await bob.db.from("mail_finds").delete().eq("id", row!.id);
    expect(await must(alice.db.from("mail_finds").select("id").eq("id", row!.id))).toHaveLength(1);
    const insert = { user_id: alice.id, kind: "order", details: {}, fingerprint: "e".repeat(64) };
    expect((await alice.db.from("mail_finds").insert(insert)).error?.code).toBe("42501");
    expect((await alice.db.from("mail_finds").update({ kind: "refund" }).eq("id", row!.id)).error?.code).toBe("42501");
    expect(
      (await alice.db.from("mail_addresses").insert({ user_id: alice.id, code: "a".repeat(24) })).error?.code,
    ).toBe("42501");
    expect((await anonymous().rpc("set_mail_address", { p_on: true })).error?.code).toBe("42501");
    await must(alice.db.from("mail_finds").delete().eq("id", row!.id).select());
  });
  it("bring a PDF along, but only a PDF and only a small one", async () => {
    const code = await address(alice.db);
    const file = async (bytes: Buffer | string) => {
      await must(
        send(code, { p_kind: "invoice", p_file: typeof bytes === "string" ? bytes : bytes.toString("base64") }),
      );
      const { rows } = await pg.query(
        "select file_bytes from public.mail_finds where user_id = $1 order by created_at desc limit 1",
        [alice.id],
      );
      return rows[0].file_bytes;
    };
    const pdf = (size: number) => Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(size - 5)]);
    expect(await file(pdf(1000))).toBe(1000);
    expect(await file(Buffer.from("<html>hello"))).toBeNull();
    expect(await file(pdf(400_001))).toBeNull();
    expect(await file("not base64 at all!")).toBeNull();
    expect((await bob.db.from("mail_finds").select("file").not("file", "is", null)).data).toEqual([]);
    expect((await must(alice.db.from("mail_finds").select("file").not("file", "is", null)))[0]!.file).toMatch(
      /^\\x255044462d/,
    );
  });
  it("are kept with a file although the order is there", async () => {
    const code = await address(alice.db);
    await addOrder(alice.db, { order_number: "WITH-FILE-1" });
    const p_details = { orderNumber: "WITH-FILE-1" };
    expect(await must(send(code, { p_details }))).toBe("known");
    expect(await must(send(code, { p_details, p_file: "JVBERi0=" }))).toBe("stored");
  });
  it("refuse what does not look like a find", async () => {
    const code = await address(alice.db);
    for (const change of [
      { p_kind: "advert" },
      { p_sender: "x".repeat(201) },
      { p_details: [] },
      { p_details: { text: Array.from({ length: 4000 }, () => crypto.randomUUID()).join("") } },
      { p_fingerprint: "short" },
    ])
      expect((await send(code, change)).error).not.toBeNull();
  });
  it("stop at sixty an hour and at a hundred that wait", async () => {
    const code = await address(bob.db);
    await pg.query("update private.rate_limits set hits = 60 where subject = $1 and bucket = 'mail_in'", [bob.id]);
    expect(await must(send(code))).toBe("limit");
    await pg.query("delete from private.rate_limits where subject = $1", [bob.id]);
    await pg.query(
      `insert into public.mail_finds (user_id, kind, details, fingerprint)
       select $1, 'invoice', '{}', md5(i::text) || md5(i::text) from generate_series(1, 100) i`,
      [bob.id],
    );
    expect(await must(send(code))).toBe("full");
  });
});
