import { describe, expect, it } from "vitest";
import { countsFromOrder, findShop, previewReturn, type Shop } from "@/features/orders/estimate";
import {
  arrivalDay,
  arrivalOf,
  emptyItem,
  filledItems,
  knownPrices,
  productSum,
  toInput,
  type FormState,
} from "@/features/orders/form-state";
import { orderInput } from "@/features/orders/schema";
import { translator } from "@/i18n/translate";
import { addDays, todayIn } from "@/lib/dates";
import { piecesToLines } from "@/features/capture/pdf-pages";

const today = todayIn("UTC");
const day = (n: number) => addDays(today, n);
const base: FormState = {
  retailerName: "Zalando",
  arrival: "before_yesterday",
  status: "ordered",
  deliveredOn: day(-2),
  orderedOn: "",
  fromBusiness: null,
  items: [{ ...emptyItem("0"), name: "Sneaker" }],
  total: 8995,
  orderNumber: "",
  currency: "EUR",
  shipping: null,
  discount: null,
  returnDeadline: "",
  notes: "",
  tracking: { carrier: "", number: "" },
};
const parse = (change: Partial<FormState> = {}) =>
  orderInput.safeParse(toInput({ ...base, ...change }, { askBusiness: false }));
const problems = (change: Partial<FormState>) => {
  const result = parse(change);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]));
};

describe("the shortest order", () => {
  it("needs shop, arrival, product and amount, nothing else", () => {
    expect(parse().data).toMatchObject({
      status: "delivered",
      orderedOn: day(-2),
      orderedOnKnown: false,
      totalMinor: 8995,
      items: [{ name: "Sneaker", quantity: 1, unitPriceMinor: 8995 }],
    });
  });
  it("asks for what is missing instead of assuming it", () => {
    expect(problems({ arrival: null })).toEqual({ status: "Choose whether it has arrived." });
    expect(problems({ total: null })).toEqual({ totalMinor: "Enter what you paid." });
    expect(problems({ arrival: "not_yet" })).toEqual({
      orderedOn: "Add the day you ordered. It is in the order confirmation.",
    });
    expect(problems({ arrival: "other", deliveredOn: "" })).toHaveProperty("deliveredOn");
  });
  it("a parcel number means it is on the way", () => {
    const tracking = { carrier: "dhl", number: "JJD000390007577012345" };
    expect(parse({ arrival: "not_yet", orderedOn: day(-1), tracking }).data?.status).toBe("shipped");
  });
});

describe("dates", () => {
  it.each([
    [{ orderedOn: "2027-05-01" }, "orderedOn"],
    [{ orderedOn: "0206-12-20" }, "orderedOn"],
    [{ orderedOn: day(2) }, "orderedOn"],
    [{ arrival: "other", deliveredOn: day(5) }, "deliveredOn"],
    [{ returnDeadline: "2099-01-01" }, "returnDeadline"],
  ] as [Partial<FormState>, string][])("%o is refused", (change, field) => {
    // The year 2027 is only impossible while it has not come.
    if (change.orderedOn === "2027-05-01" && today > "2027-04-30") return;
    expect(Object.keys(problems(change))).toEqual([field]);
  });
  it("a wrong order points at the order date, not at the delivery", () => {
    expect(problems({ orderedOn: day(0) })).toEqual({ orderedOn: "This is after the delivery. Check both dates." });
  });
  it("chips and days fit together", () => {
    expect(arrivalDay("yesterday", "2027-01-01")).toBe("2026-12-31");
    expect(arrivalOf("2026-12-30", "2027-01-01")).toBe("before_yesterday");
    expect(arrivalOf("2026-12-29", "2027-01-01")).toBe("other");
  });
});

describe("prices that are not known", () => {
  const three = ["Cup", "Bowl", "Candle"].map((name, i) => ({ ...emptyItem(String(i)), name }));
  it("stay unknown when several products share one amount", () => {
    expect(knownPrices({ ...base, items: three })).toEqual([null, null, null]);
    expect(productSum({ ...base, items: three })).toBeNull();
    expect(parse({ items: three }).data?.items.map((i) => i.unitPriceMinor)).toEqual([null, null, null]);
  });
  it("one product costs what is left after shipping and discount", () => {
    expect(knownPrices({ ...base, shipping: 495, discount: 1000 })).toEqual([9500]);
  });
  it("two pieces share the amount only when it divides evenly", () => {
    const item = { ...emptyItem("0"), name: "Sock", quantity: "2" };
    expect(knownPrices({ ...base, items: [item], total: 1000 })).toEqual([500]);
    expect(knownPrices({ ...base, items: [item], total: 1001 })).toEqual([null]);
  });
  it("the amount follows the products only when every price is there", () => {
    const [a, b] = [
      { ...three[0]!, price: 1000, quantity: "2" },
      { ...three[1]!, price: 500 },
    ];
    expect(productSum({ items: [a, b], shipping: 495, discount: null })).toBe(2995);
    expect(productSum({ items: [a, three[1]!], shipping: null, discount: null })).toBeNull();
    expect(parse({ items: [a, three[1]!], total: null }).success).toBe(false);
  });
  it("lines that were opened and not used are left out", () => {
    expect(filledItems([three[0]!, emptyItem("9")])).toHaveLength(1);
    expect(filledItems([emptyItem("9")])).toHaveLength(1);
  });
});

describe("the line above the button", () => {
  const shop = (change: Partial<Shop> = {}): Shop => ({
    id: "1",
    name: "Zalando",
    windowDays: 30,
    basis: "delivery",
    own: false,
    sellers: "shop",
    special: [],
    ...change,
  });
  const preview = (s: Shop | null, change = {}) =>
    previewReturn(
      {
        shop: s,
        shopName: s?.name ?? "Nordlicht",
        status: "delivered",
        orderedOn: null,
        deliveredOn: "2026-12-25",
        returnDeadline: null,
        fromBusiness: null,
        ...change,
      },
      { today: "2026-12-27", country: "DE", reminderDays: 3, t: translator("en"), locale: "en-DE" },
    );
  it("says until when and that it is estimated", () => {
    expect(preview(shop())).toMatchObject({ deadline: "2027-01-24", text: "Return by 24 Jan 2027 (estimated)" });
    expect(preview(null)).toMatchObject({ deadline: "2027-01-08" });
    expect(preview(shop(), { returnDeadline: "2027-02-01" })?.text).toBe("Return by 1 Feb 2027");
  });
  it("does not count a shop's days from a day nobody entered", () => {
    const ikea = shop({ name: "IKEA", windowDays: 365, basis: "order" });
    expect(countsFromOrder(ikea)).toBe(true);
    expect(preview(ikea)?.deadline).toBe("2027-01-08");
    expect(preview(ikea)?.reason).toContain("IKEA counts from the order");
    expect(preview(ikea, { orderedOn: "2026-12-20" })?.deadline).toBe("2027-12-20");
  });
  it("estimates nothing for private sellers", () => {
    expect(preview(shop({ sellers: "private", windowDays: null }))?.deadline).toBeUndefined();
    const mixed = shop({ sellers: "mixed", windowDays: null });
    expect(preview(mixed)?.deadline).toBeUndefined();
    expect(preview(mixed, { fromBusiness: false })?.text).toBe("No return date is estimated.");
    expect(preview(mixed, { fromBusiness: true })?.deadline).toBe("2027-01-08");
  });
  it("says nothing before there is something to say", () => {
    expect(preview(null, { shopName: "" })).toBeNull();
    expect(preview(shop(), { deliveredOn: null })).toBeNull();
  });
  it("prefers the person's own version of a shop", () => {
    expect(findShop([shop(), shop({ id: "2", own: true })], " zalando ")?.id).toBe("2");
    expect(findShop([shop()], "")).toBeNull();
  });
});

describe("text of a PDF page", () => {
  it("puts pieces of one height into one line and marks columns", () => {
    const p = (text: string, x: number, y: number) => ({ text, x, y, width: text.length * 5, height: 10 });
    expect(
      piecesToLines([p("89,95 €", 400, 700), p("Gesamt", 50, 700.5), p("betrag", 80, 700), p("RECHNUNG", 50, 760)]),
    ).toEqual(["RECHNUNG", "Gesamtbetrag\t89,95 €"]);
  });
});
