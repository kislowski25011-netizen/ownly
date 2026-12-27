import { describe, expect, it } from "vitest";
import { applyCapture } from "@/features/capture/apply";
import { readPurchase } from "@/features/capture/parse";
import { draftPlace, dropDraft, keepDraft, readDraft, type Draft } from "@/features/orders/draft";
import { emptyItem, type FormState } from "@/features/orders/form-state";
import { looksLikeTwoAmounts } from "@/lib/money";

const empty: FormState = {
  retailerName: "",
  arrival: null,
  status: "ordered",
  deliveredOn: "",
  orderedOn: "",
  fromBusiness: null,
  items: [emptyItem("0")],
  total: null,
  orderNumber: "",
  currency: "EUR",
  shipping: null,
  discount: null,
  returnDeadline: "",
  notes: "",
  tracking: { carrier: "", number: "" },
};

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  };
}
const draft = (name: string): Draft => ({ form: { ...empty, retailerName: name }, found: {}, requestId: "r-1" });

describe("a draft on the device", () => {
  it("comes back with the same request id", () => {
    const storage = memory();
    keepDraft(storage, "lena", "new", draft("Zalando"));
    expect(readDraft(storage, "lena", "new")).toMatchObject({ form: { retailerName: "Zalando" }, requestId: "r-1" });
  });
  it("is never shown to another account and is deleted by it", () => {
    const storage = memory();
    keepDraft(storage, "lena", "new", draft("Zalando"));
    expect(readDraft(storage, "bernd", "new")).toBeNull();
    expect(storage.length).toBe(0);
    expect(readDraft(storage, "lena", "new")).toBeNull();
  });
  it("belongs to one form, and one version of a saved order", () => {
    const storage = memory();
    keepDraft(storage, "lena", draftPlace({}), draft("A"));
    keepDraft(storage, "lena", draftPlace({ id: "o1", updatedAt: "t1" }), draft("B"));
    expect(readDraft(storage, "lena", draftPlace({ id: "o1", updatedAt: "t2" }))).toBeNull();
    dropDraft(storage, "lena", "new");
    expect(readDraft(storage, "lena", "new")).toBeNull();
    expect(readDraft(storage, "lena", draftPlace({ id: "o1", updatedAt: "t1" }))?.form.retailerName).toBe("B");
  });
  it("is gone after a week", () => {
    const storage = memory();
    keepDraft(storage, "lena", "new", draft("A"), 0);
    expect(readDraft(storage, "lena", "new", 6 * 86_400_000)).not.toBeNull();
    expect(readDraft(storage, "lena", "new", 8 * 86_400_000)).toBeNull();
  });
  it("does not break the form when the device refuses or holds nonsense", () => {
    const full = {
      ...memory(),
      setItem: () => {
        throw new Error("full");
      },
    } as Storage;
    expect(() => keepDraft(full, "lena", "new", draft("A"))).not.toThrow();
    const odd = memory();
    odd.setItem("ownly-order-draft", "{not json");
    expect(readDraft(odd, "lena", "new")).toBeNull();
  });
});

describe("found values in the form", () => {
  const categories = [{ id: "c-home", slug: "home" }];
  const text = "Bestellnummer: A-1002\n1 x Stehlampe 40,00 €\nVersandkosten 5,00 €\nGesamtbetrag 45,00 €";
  const capture = readPurchase(text, { shops: [], today: "2026-12-27", currency: "EUR" });
  it("are filled in with the line they came from", () => {
    const { form, sources } = applyCapture(empty, {}, capture, categories);
    expect(form).toMatchObject({ orderNumber: "A-1002", total: 4500, shipping: 500, arrival: null, orderedOn: "" });
    expect(form.items).toMatchObject([{ name: "Stehlampe", quantity: "1", price: 4000, categoryId: "c-home" }]);
    expect(sources).toMatchObject({ total: "Gesamtbetrag 45,00 €", items: "1 x Stehlampe 40,00 €" });
  });
  it("never replace what a person typed", () => {
    const typed = { ...empty, orderNumber: "mine", total: 100, items: [{ ...emptyItem("0"), name: "Lampe" }] };
    const { form, sources } = applyCapture(typed, {}, capture, categories);
    expect(form).toMatchObject({ orderNumber: "mine", total: 100, items: [{ name: "Lampe" }] });
    expect(Object.keys(sources)).toEqual(["shipping"]);
  });
  it("are replaced by those of the next document", () => {
    const first = applyCapture(empty, {}, capture, categories);
    const other = readPurchase("Gesamtbetrag 9,99 €", { shops: [], today: "2026-12-27", currency: "EUR" });
    const second = applyCapture(first.form, first.sources, other, categories);
    expect(second.form).toMatchObject({ total: 999, orderNumber: "", shipping: null, items: [{ name: "" }] });
  });
});

describe("an amount that can mean two things", () => {
  it.each([
    ["12,345", "de-DE", [1235, 1234500]],
    ["1.299", "de-DE", null],
    ["12,34", "de-DE", null],
    ["1.299,00", "de-DE", null],
    ["12.345", "en-GB", [1235, 1234500]],
    ["1,299", "en-GB", null],
  ] as const)("%s in %s", (text, locale, expected) =>
    expect(looksLikeTwoAmounts(text, "EUR", locale)).toEqual(expected),
  );
});
