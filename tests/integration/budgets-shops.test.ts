import { beforeAll, describe, expect, it } from "vitest";
import { addOrder, anonymous, must, newUser } from "../support/database";

let alice: Awaited<ReturnType<typeof newUser>>;
let bob: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => {
  [alice, bob] = await Promise.all([newUser(), newUser()]);
});

describe("budgets by month", () => {
  const save = (months: object[], db = alice.db) =>
    db.rpc("set_month_budgets", { p_months: months as never, p_currency: "EUR" });
  const read = () =>
    must(alice.db.from("budgets").select("label, starts_on, ends_on, amount_minor").order("starts_on"));
  it("keeps a different amount for every month, including February", async () => {
    await must(
      save([
        { month: "2027-01", amount_minor: 30000 },
        { month: "2027-02", amount_minor: 25000 },
      ]).select(),
    );
    await must(save([{ month: "2028-02", amount_minor: 40000 }]).select());
    expect(await read()).toEqual([
      { label: "2027-01", starts_on: "2027-01-01", ends_on: "2027-01-31", amount_minor: 30000 },
      { label: "2027-02", starts_on: "2027-02-01", ends_on: "2027-02-28", amount_minor: 25000 },
      { label: "2028-02", starts_on: "2028-02-01", ends_on: "2028-02-29", amount_minor: 40000 },
    ]);
  });
  it("changes one month, clears another, and leaves the rest and other people alone", async () => {
    await must(save([{ month: "2027-01", amount_minor: 500 }], bob.db).select());
    const { error } = await save([
      { month: "2027-01", amount_minor: 31000 },
      { month: "2027-02", amount_minor: null },
    ]);
    expect(error).toBeNull();
    expect((await read()).map((b) => [b.label, b.amount_minor])).toEqual([
      ["2027-01", 31000],
      ["2028-02", 40000],
    ]);
    expect(await must(bob.db.from("budgets").select("amount_minor"))).toEqual([{ amount_minor: 500 }]);
  });
  it("saves nothing when one month is wrong", async () => {
    const { error } = await save([
      { month: "2027-05", amount_minor: 100 },
      { month: "2027-13", amount_minor: 100 },
    ]);
    expect(error).not.toBeNull();
    expect((await read()).map((b) => b.label)).not.toContain("2027-05");
  });
  it("is closed to visitors", async () => {
    expect((await save([{ month: "2027-01", amount_minor: 1 }], anonymous())).error).not.toBeNull();
  });
});

describe("a user's own shop rules", () => {
  const shopOf = async (db: typeof alice.db, order: string) =>
    (
      await must(
        db
          .from("orders")
          .select("retailer:retailers (id, name, user_id, return_window_days, website)")
          .eq("id", order)
          .single(),
      )
    ).retailer;
  it("copies a shared shop and moves only the user's orders to it", async () => {
    const [first, second, other] = await Promise.all([
      addOrder(alice.db, { retailer_name: "Amazon" }),
      addOrder(alice.db, { retailer_name: "Amazon" }),
      addOrder(bob.db, { retailer_name: "Amazon" }),
    ]);
    const shared = await shopOf(alice.db, first);
    expect(shared.user_id).toBeNull();
    const own = await must(
      alice.db.rpc("save_retailer", { p_id: shared.id, p_website: "amazon.de", p_days: 21, p_basis: "delivery" }),
    );
    for (const order of [first, second])
      expect(await shopOf(alice.db, order)).toMatchObject({ id: own, user_id: alice.id, return_window_days: 21 });
    expect(await shopOf(bob.db, other)).toEqual(shared);

    // Later orders find the user's version, and saving again changes it in place.
    const third = await addOrder(alice.db, { retailer_name: "amazon" });
    expect((await shopOf(alice.db, third)).id).toBe(own);
    const again = await must(alice.db.rpc("save_retailer", { p_id: own, p_website: "", p_days: 30, p_basis: "order" }));
    expect(again).toBe(own);
    expect(await shopOf(alice.db, third)).toMatchObject({ return_window_days: 30, website: null });
  });
  it("cannot touch another person's shop", async () => {
    const order = await addOrder(alice.db, { retailer_name: "Alice's corner shop" });
    const { id } = await shopOf(alice.db, order);
    const { error } = await bob.db.rpc("save_retailer", { p_id: id, p_website: "", p_days: 1, p_basis: "order" });
    expect(error?.code).toBe("P0002");
    expect((await shopOf(alice.db, order)).return_window_days).toBeNull();
  });
});
