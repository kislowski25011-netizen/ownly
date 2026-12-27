import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addOrder, must, newUser, postgres } from "../support/database";

const pdf = (size = 200) => {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode("%PDF-1.4\n"));
  return new Blob([bytes], { type: "application/pdf" });
};

describe("adding an order", () => {
  let anna: Awaited<ReturnType<typeof newUser>>;
  let ben: Awaited<ReturnType<typeof newUser>>;
  let pg: Awaited<ReturnType<typeof postgres>>;
  beforeAll(async () => {
    [anna, ben] = await Promise.all([newUser(), newUser()]);
    pg = await postgres();
  });
  afterAll(async () => {
    await Promise.all([anna, ben].map((u) => u.db.rpc("delete_my_account")));
    await pg.end();
  });

  it("keeps a price that is not known apart from a price of zero", async () => {
    const id = await addOrder(anna.db, {}, [
      { name: "Cup", quantity: 1, unit_price_minor: 0, price_known: false },
      { name: "Free sample", quantity: 1, unit_price_minor: 0 },
    ]);
    const read = () =>
      must(
        anna.db
          .from("order_items")
          .select("id, name, unit_price_minor, price_known")
          .eq("order_id", id)
          .order("position"),
      );
    const items = await read();
    expect(items.map((i) => i.price_known)).toEqual([false, true]);
    await addOrder(anna.db, {}); // Another order must not be touched by the next step.
    await must(
      anna.db.rpc("save_order", {
        p_id: id,
        p_order: {
          retailer_name: "Zalando",
          status: "ordered",
          ordered_on: "2026-06-01",
          currency: "EUR",
          total_minor: 1000,
        },
        p_items: [{ id: items[0]!.id, name: "Cup", quantity: 1, unit_price_minor: 700, price_known: true }],
      }),
    );
    expect(await read()).toMatchObject([{ name: "Cup", unit_price_minor: 700, price_known: true }]);
  });
  it("refuses a price that is said to be unknown", async () => {
    await expect(
      addOrder(anna.db, {}, [{ name: "Cup", quantity: 1, unit_price_minor: 500, price_known: false }]),
    ).rejects.toMatchObject({ code: "23514" });
  });
  it("saves the same form once, also when it arrives twice at the same moment", async () => {
    const request_id = crypto.randomUUID();
    const ids = await Promise.all([1, 2, 3].map(() => addOrder(ben.db, { request_id })));
    expect(new Set(ids).size).toBe(1);
    expect(await must(ben.db.from("orders").select("id").eq("request_id", request_id))).toHaveLength(1);
    // The id belongs to one account: for another one it is a new order.
    expect(await addOrder(anna.db, { request_id })).not.toBe(ids[0]);
  });
  it("refuses to overwrite a newer version", async () => {
    const id = await addOrder(anna.db);
    const seen = (await must(anna.db.from("orders").select("updated_at").eq("id", id).single())).updated_at;
    const save = (notes: string) =>
      anna.db.rpc("save_order", {
        p_id: id,
        p_order: {
          retailer_name: "Zalando",
          status: "ordered",
          ordered_on: "2026-06-01",
          currency: "EUR",
          total_minor: 1,
          notes,
          updated_at: seen,
        },
        p_items: [{ name: "Cup", quantity: 1, unit_price_minor: 1 }],
      });
    expect((await save("first")).error).toBeNull();
    expect((await save("second")).error).toMatchObject({ code: "P0001" });
    expect((await must(anna.db.from("orders").select("notes").eq("id", id).single())).notes).toBe("first");
  });

  it("an upload address takes one file of the person's own, up to exactly 10 MiB", async () => {
    const storage = anna.db.storage.from("documents");
    const place = async () => must(storage.createSignedUploadUrl(`${anna.id}/${crypto.randomUUID()}.pdf`));
    const put = (url: string, body: Blob) =>
      fetch(url, { method: "PUT", headers: { "Content-Type": body.type }, body }).then((r) => r.status);
    const limit = 10 * 1024 * 1024;
    const [exact, above, html] = await Promise.all([place(), place(), place()]);
    expect(await put(exact.signedUrl, pdf(limit))).toBe(200);
    expect(await put(exact.signedUrl, pdf())).not.toBe(200);
    expect(await put(above.signedUrl, pdf(limit + 1))).toBeGreaterThanOrEqual(400);
    expect(await put(html.signedUrl, new Blob(["<script>"], { type: "text/html" }))).toBeGreaterThanOrEqual(400);
    expect((await storage.info(exact.path)).data?.size).toBe(limit);
    expect((await storage.createSignedUploadUrl(`${ben.id}/${crypto.randomUUID()}.pdf`)).error).not.toBeNull();
    // Storage objects do not go with the account in the database, so the test cleans up itself.
    await storage.remove([exact.path]);
  }, 60_000);
});
