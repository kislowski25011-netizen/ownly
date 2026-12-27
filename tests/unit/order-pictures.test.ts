import { describe, expect, it } from "vitest";
import { photoName } from "@/features/export/archive";
import { orderGlance } from "@/features/orders/glance";
import { productKind } from "@/features/orders/kind";
import { translator } from "@/i18n/translate";

describe("the model for a product without a photo", () => {
  it.each([
    ["Trail running shoes", "sports", "shoes"],
    ["Sneaker weiß", null, "shoes"],
    ["Schuhregal", "home", "furniture"],
    ["Handschuhe", "fashion", "fashion"],
    ["Shoe polish", null, "other"],
    ["Wall shelf, oak", "home", "furniture"],
    ["Esstisch Eiche", "home", "furniture"],
    ["Tischlampe", "home", "home"],
    ["Table lamp", "home", "home"],
    ["Bettwäsche", "home", "home"],
    ["Blumentopf", "home", "home"],
    ["Hand blender", "home", "kitchen"],
    ["Kochtopf 24 cm", "home", "kitchen"],
    ["Kitchen radio", "electronics", "electronics"],
    ["Linen shirt", "my own category", "fashion"],
    ["XR-2000", null, "other"],
  ])("%s (%s) is shown as %s", (name, category, kind) => expect(productKind(name, category)).toBe(kind));
});

describe("invoice, delivery, return and refund at a glance", () => {
  const order = {
    id: "o1",
    status: "delivered" as const,
    currency: "EUR",
    documents: [],
    returns: [],
    refunds: [],
    shipments: [],
  };
  const stages = [
    { key: "delivered", label: "Delivered", detail: "30 Nov", tone: "neutral" },
    { key: "return", label: "Return window", detail: "Until 30 Dec", tone: "warning", estimated: true },
  ] as never;
  const see = (change: object = {}, line = stages) =>
    Object.fromEntries(
      orderGlance({ ...order, ...change }, line, { t: translator("en"), locale: "en-GB" }).map((g) => [g.key, g]),
    );

  it("says what is missing and never links to something that is not there", () => {
    const { invoice, delivery, return: back, refund } = see();
    expect(invoice).toMatchObject({ value: "Not saved yet" });
    expect(invoice!.open).toBeUndefined();
    expect(delivery!.open).toEqual({ href: "#delivery", label: "Add tracking number" });
    expect(back).toMatchObject({ value: "Until 30 Dec", note: "Estimated", open: { href: "#return-window" } });
    expect(refund).toMatchObject({ value: "Nothing open", note: "There is no return for this order." });
    expect(refund!.open).toBeUndefined();
  });

  it("opens the invoice, not any other document", () => {
    const documents = [
      { id: "d1", title: "Guarantee", kind: "warranty" },
      { id: "d2", title: "Invoice 7", kind: "invoice" },
    ];
    expect(see({ documents }).invoice!.open!.href).toBe("/api/documents/d2/file");
  });

  it("opens the latest return and keeps money that came without one", () => {
    const returns = [
      { id: "old", createdAt: "2026-11-01T10:00:00Z" },
      { id: "new", createdAt: "2026-12-01T10:00:00Z" },
    ];
    expect(see({ returns }).return!.open!.href).toBe("/returns/new");
    expect(see({ refunds: [{ receivedMinor: 1000 }, { receivedMinor: 250 }] }).refund!.value).toBe("€12.50 received");
  });

  it("offers nothing for a cancelled order", () => {
    const { delivery, return: back } = see({ status: "cancelled" }, [] as never);
    expect(delivery).toMatchObject({ value: "No delivery", open: undefined });
    expect(back).toMatchObject({ value: "Not needed", open: undefined });
  });
});

it("names a photo in the export like the record of its product, without the account", () =>
  expect(photoName("11111111-1111-4111-8111-111111111111/photos/a.jpg")).toBe("photos/a.jpg"));
