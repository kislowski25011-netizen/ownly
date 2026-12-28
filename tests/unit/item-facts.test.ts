import { describe, expect, it } from "vitest";
import { itemFacts } from "@/features/orders/item-facts";
import { translator } from "@/i18n/translate";

type Order = Parameters<typeof itemFacts>[1];
const back = (id: string, items: string[], change = {}) => ({
  id,
  status: "refunded" as const,
  createdAt: id,
  declaredOn: null,
  shippedOn: "2026-12-10",
  askedOn: null,
  items: items.map((orderItemId) => ({ orderItemId, quantity: 1 })),
  ...change,
});
const refund = (returnId: string, change = {}) => ({
  id: "f",
  returnId,
  status: "received" as const,
  expectedMinor: 4000,
  receivedMinor: 3701,
  receivedOn: "2026-12-20",
  note: null,
  ...change,
});
const order = (change: Partial<Order> = {}): Order => ({
  status: "delivered",
  currency: "EUR",
  returns: [],
  refunds: [],
  documents: [{ id: "i", title: "Invoice 1", kind: "invoice" }],
  ...change,
});
const facts = (item: string, o: Order) =>
  Object.fromEntries(
    itemFacts({ id: item }, o, [{ key: "delivered", label: "Delivered", detail: "5 Dec" }], {
      t: translator("en"),
      locale: "en-GB",
      today: "2026-12-28",
    }).map((f) => [f.key, f]),
  );

describe("what is known about one product", () => {
  const credit = { id: "c", title: "Credit note 1", kind: "credit_note" };
  const documents = [...order().documents, credit];
  it("differs between the products of an order", () => {
    const o = order({ returns: [back("r", ["a"])], refunds: [refund("r")], documents });
    const [a, b] = [facts("a", o), facts("b", o)];
    expect(a.delivery!.value).toBe("Delivered, 5 Dec");
    expect(a.invoice!.file!.href).toBe("/api/documents/i/file");
    expect(a.return).toMatchObject({ value: "Sent back, 10 Dec", href: "/returns/r" });
    expect(a.refund!.value).toBe("€37.01 on 20 Dec");
    expect(a.refund!.file!.href).toBe("/api/documents/c/file");
    expect(b.return!.value).toBe("Not sent back");
    expect(b.refund).toBeUndefined();
  });
  it("names no share of a refund for several products", () => {
    const o = order({ returns: [back("r", ["a", "b"])], refunds: [refund("r")], documents });
    expect(facts("a", o).refund!.value).toBe("Received 20 Dec");
  });
  it("says what is missing, and does not guess whose credit note it is", () => {
    const o = order({
      returns: [back("r1", ["a"]), back("r2", ["b"], { status: "shipped" })],
      refunds: [refund("r1"), refund("r2", { status: "pending", receivedMinor: 0, receivedOn: null })],
      documents: [credit],
    });
    expect(facts("a", o).invoice).toMatchObject({ value: "Not saved yet", file: undefined });
    expect(facts("a", o).refund!.file).toBeUndefined();
    expect(facts("b", o).refund!.value).toBe("Waiting for money");
  });
});
