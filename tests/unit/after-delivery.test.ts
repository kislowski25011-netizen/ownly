import { describe, expect, it } from "vitest";
import { translator } from "@/i18n/translate";
import { buildNotices } from "@/features/insights/insights";
import { answerFor } from "@/features/orders/answer";
import { buildLifeline, orderHeadline } from "@/features/orders/lifeline";
import { isGermanHoliday, lastWorkingDay } from "@/features/returns/calendar";
import { getReturnWindow, nextReturnStep, type ReturnPolicyInput } from "@/features/returns/lifecycle";
import { canStillGoBack, piecesGoingBack } from "@/features/returns/pieces";
import { expectedRefund, moneyState, openAmount, openRefunds } from "@/features/returns/refund";
import { statutoryEstimate } from "@/features/returns/rights";
import { spendByCategory } from "@/features/spending/calculations";
import { allArrived, arrivalDay } from "@/features/tracking/arrival";
import { addDays, addMonths, todayIn } from "@/lib/dates";
import { formatDay, formatWeekday } from "@/lib/format";

const t = translator("de");
const ctx = (today: string, country = "DE") => ({ today, country, reminderDays: 5, t });
const unknownShop = { name: "Shop", windowDays: null, basis: "delivery" };
const order = (change: Partial<ReturnPolicyInput>): ReturnPolicyInput => ({
  status: "delivered",
  orderedOn: "2026-12-08",
  deliveredOn: "2026-12-11",
  returnDeadline: null,
  retailer: unknownShop,
  ...change,
});

describe("days", () => {
  it("counts from the day after the delivery, over month ends and midnight in Berlin", () => {
    const june = order({ orderedOn: "2026-06-01", deliveredOn: "2026-06-05" });
    expect(getReturnWindow(june, ctx("2026-06-10")).deadline).toBe("2026-06-19");
    expect(addMonths("2028-02-29", 24)).toBe("2030-02-28");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(todayIn("Europe/Berlin", new Date("2026-12-26T23:30:00Z"))).toBe("2026-12-27");
  });
  it("knows the holidays that all of Germany has, and no others", () => {
    const holidays = ["2026-04-03", "2026-04-06", "2026-05-14", "2026-05-25", "2027-03-26", "2027-05-17", "2026-10-03"];
    for (const day of holidays) expect(isGermanHoliday(day), day).toBe(true);
    // Corpus Christi, Reformation Day, Christmas Eve, Easter Sunday: not in every state, or no holiday by law.
    for (const day of ["2026-06-04", "2026-10-31", "2026-12-24", "2026-04-05"])
      expect(isGermanHoliday(day), day).toBe(false);
  });
  it("moves a last day to the next working day in Germany only", () => {
    expect(lastWorkingDay("2026-12-25", "DE")).toBe("2026-12-28");
    expect(lastWorkingDay("2027-03-26", "DE")).toBe("2027-03-30");
    expect(lastWorkingDay("2026-12-25", "FR")).toBe("2026-12-25");
    expect(lastWorkingDay("2026-12-23", "DE")).toBe("2026-12-23");
  });
  it("shows the year of another year", () => {
    expect(formatDay("2027-12-27", "de-DE", "2026-12-27")).toBe("27. Dez. 2027");
    expect(formatDay("2026-12-31", "de-DE", "2026-12-27")).toBe("31. Dez.");
    expect(formatWeekday("2027-01-04", "de-DE", "2026-12-27")).toBe("Montag, 4. Januar 2027");
    expect(formatWeekday("2026-12-31", "en-DE", "2026-12-27")).toBe("Thursday 31 December");
  });
});

describe("return window", () => {
  it("stays open until the working day after a holiday or weekend", () => {
    expect(getReturnWindow(order({}), ctx("2026-12-27"))).toMatchObject({ state: "due_soon", deadline: "2026-12-28" });
    const second = order({ deliveredOn: "2026-12-18" });
    expect(getReturnWindow(second, ctx("2026-12-27")).deadline).toBe("2027-01-04");
  });
  it("is not over while the parcel has not arrived, although the shop counts from the order", () => {
    const decathlon = { name: "Decathlon", windowDays: 30, basis: "order" };
    const shipped = order({ status: "shipped", orderedOn: "2026-11-15", deliveredOn: null, retailer: decathlon });
    expect(getReturnWindow(shipped, ctx("2026-12-27")).state).toBe("waiting");
  });
  it("never goes below the 14 days of the law, also with a rule the person saved", () => {
    const own = { name: "Shop", windowDays: 7, basis: "order", own: true };
    const saved = order({ orderedOn: "2026-06-01", deliveredOn: "2026-06-05", retailer: own });
    expect(getReturnWindow(saved, ctx("2026-06-10"))).toMatchObject({ state: "open", deadline: "2026-06-19" });
  });
  it("invents no 14 days where private people sell, and asks instead", () => {
    const vinted = { ...unknownShop, name: "Vinted", sellers: "private" as const };
    const at = (boughtFromBusiness: boolean | null) =>
      getReturnWindow(order({ retailer: vinted, boughtFromBusiness }), ctx("2026-12-20"));
    expect(at(null)).toMatchObject({ state: "unknown", askSeller: true });
    expect(at(false)).toMatchObject({ state: "unknown", deadline: null });
    expect(at(false).askSeller).toBeUndefined();
    expect(at(true)).toMatchObject({ basis: "withdrawal", deadline: "2026-12-28" });
  });
  it("does not count from an order date that only stands in", () => {
    const shop = { name: "Shop", windowDays: 30, basis: "order" };
    const guess = order({ orderedOn: "2026-12-11", orderedOnKnown: false, retailer: shop });
    expect(getReturnWindow(guess, ctx("2026-12-20"))).toMatchObject({ basis: "withdrawal", deadline: "2026-12-28" });
    expect(getReturnWindow(guess, ctx("2026-12-20", "US")).state).toBe("unknown");
  });
});

describe("the next step of a return", () => {
  const legal = { deadline: "2026-12-28", basis: "withdrawal", estimated: true } as const;
  it("asks for the declaration first and gives 14 days for the parcel after it", () => {
    expect(nextReturnStep({ declaredOn: null }, legal, "2026-12-28", "2026-12-27")).toMatchObject({
      step: "declare",
      by: "2026-12-28",
    });
    expect(nextReturnStep({ declaredOn: "2026-12-27" }, legal, "2026-12-28", "2026-12-28")).toMatchObject({
      step: "send",
      by: "2027-01-10",
      declared: true,
    });
  });
  it("says when it is too late, and only sends when the shop gives longer", () => {
    expect(nextReturnStep({ declaredOn: null }, legal, "2026-12-28", "2026-12-29").step).toBe("late");
    const shop = { deadline: "2027-01-20", basis: "retailer", estimated: true } as const;
    expect(nextReturnStep({ declaredOn: null }, shop, "2026-12-28", "2026-12-27")).toMatchObject({
      step: "send",
      by: "2027-01-20",
      declared: false,
    });
  });
});

describe("what still can go back", () => {
  const shoes = (status: "closed" | "rejected" | "shipped" | "refunded", quantity = 1) => ({
    status,
    items: [{ orderItemId: "a", quantity }],
  });
  it("gives the pieces of a closed or rejected return back", () => {
    expect(piecesGoingBack([shoes("shipped"), shoes("refunded", 2), shoes("closed", 5)])).toEqual({ a: 3 });
    expect(piecesGoingBack([shoes("shipped"), shoes("refunded", 2)], "refunded")).toEqual({ a: 2 });
  });
  it("is over when nothing is left or the person keeps it", () => {
    const window = { state: "open" as const };
    expect(canStillGoBack({ returnWindow: window, openPieces: 1, keptOn: null })).toBe(true);
    expect(canStillGoBack({ returnWindow: window, openPieces: 0, keptOn: null })).toBe(false);
    expect(canStillGoBack({ returnWindow: window, openPieces: 1, keptOn: "2026-12-20" })).toBe(false);
  });
  it.each(["closed", "rejected", "shipped"] as const)("still warns about the rest after a %s return", (status) => {
    const june = order({ orderedOn: "2026-06-01", deliveredOn: "2026-06-05" });
    const notices = buildNotices({
      today: "2026-06-17",
      orders: [
        {
          id: "o",
          title: "5 Artikel",
          status: "delivered",
          retailer: { name: "Shop" },
          orderedOn: "2026-06-01",
          openPieces: 4,
          keptOn: null,
          withdrawalUntil: "2026-06-19",
          currency: "EUR",
          shipments: [],
          refunds: [],
          returns: [{ id: "r", status }],
          returnWindow: getReturnWindow(june, ctx("2026-06-17")),
        },
      ],
      returns: [],
      budget: null,
      documentsToReview: [],
      money: String,
      day: (d) => d,
      t,
    });
    expect(notices.map((n) => n.kind)).toContain("return_deadline");
  });
});

describe("expected refund", () => {
  const lines = [
    { id: "a", quantity: 2, unitPriceMinor: 4000 },
    { id: "b", quantity: 1, unitPriceMinor: 2000 },
  ];
  // 100 of goods, 10 off, 5 shipping.
  const paid = { totalMinor: 9500, shippingMinor: 500, lines };
  it("shares the discount and leaves the shipping out of a partial return", () => {
    expect(expectedRefund(paid, { a: 1 })).toBe(3600);
    expect(expectedRefund(paid, { b: 1 })).toBe(1800);
    expect(expectedRefund(paid, {})).toBe(0);
  });
  it("includes the shipping once everything goes back, never more than was paid", () => {
    expect(expectedRefund(paid, { a: 2, b: 1 })).toBe(9500);
    expect(expectedRefund(paid, { a: 1, b: 1 }, 3600, { a: 1 })).toBe(5900);
    expect(expectedRefund(paid, { a: 1 }, 9000)).toBe(500);
  });
  it("never puts the price of an unknown product on a known one", () => {
    const some = { ...paid, lines: lines.map((l, i) => ({ ...l, unitPriceMinor: i === 0 ? 4000 : null })) };
    expect(expectedRefund(some, { a: 1 })).toBe(4000);
    expect(expectedRefund(some, { b: 1 })).toBeNull();
    expect(expectedRefund({ ...some, discountMinor: 500 }, { a: 1 })).toBeNull();
    expect(expectedRefund(some, { a: 2, b: 1 })).toBe(9500);
  });
  it("gives no number when no price is known", () => {
    const free = { ...paid, lines: lines.map((l) => ({ ...l, unitPriceMinor: 0 })) };
    expect(expectedRefund(free, { a: 1 })).toBeNull();
    expect(expectedRefund(free, { a: 2, b: 1 })).toBe(9500);
  });
});

describe("money of a return", () => {
  const refund = (receivedMinor: number, status = "pending") => ({ status, expectedMinor: 5000, receivedMinor });
  const sent = { status: "shipped", shippedOn: "2026-12-01", askedOn: null, refund: refund(0) };
  it("waits two weeks, then says it is late, and gives the shop two weeks after a question", () => {
    expect(moneyState(sent, "2026-12-15")).toBe("waiting");
    expect(moneyState(sent, "2026-12-16")).toBe("late");
    expect(moneyState({ ...sent, askedOn: "2026-12-16" }, "2026-12-30")).toBe("asked");
    expect(moneyState({ ...sent, askedOn: "2026-12-16" }, "2026-12-31")).toBe("late");
    expect(moneyState({ ...sent, refund: refund(4000) }, "2026-12-02")).toBe("short");
    expect(moneyState({ ...sent, status: "initiated" }, "2026-12-31")).toBe("none");
  });
  it("counts only what is missing, one sum per currency", () => {
    expect(openAmount(refund(4000))).toBe(1000);
    expect(openAmount(refund(4000, "received"))).toBe(0);
    expect(
      openRefunds([
        { order: { currency: "EUR" }, refund: refund(4000) },
        { order: { currency: "EUR" }, refund: refund(0) },
        { order: { currency: "PLN" }, refund: refund(0) },
        { order: { currency: "SEK" }, refund: null },
      ]),
    ).toEqual([
      { currency: "EUR", minor: 6000 },
      { currency: "PLN", minor: 5000 },
    ]);
  });
  it("takes a refund off the category of the product that went back", () => {
    const item = (categoryId: string, refundedMinor?: number) => ({ categoryId, lineMinor: 10000, refundedMinor });
    const spent = {
      id: "o",
      orderedOn: "2026-06-05",
      currency: "EUR",
      status: "delivered",
      totalMinor: 20000,
      refundedMinor: 10000,
      retailer: "S",
      items: [item("fashion", 10000), item("electronics")],
    };
    expect(spendByCategory([spent], { start: "2026-06-01", end: "2026-06-30" }, "EUR")).toEqual([
      { categoryId: "electronics", minor: 10000 },
    ]);
  });
});

describe("estimate of the legal rights", () => {
  const lamp = { name: "Lampe", categorySlug: "home", quantity: 1, refundedQuantity: 0 };
  const estimate = (change: Partial<Parameters<typeof statutoryEstimate>[0]> = {}) =>
    statutoryEstimate({
      country: "DE",
      status: "delivered",
      orderedOn: "2026-08-01",
      deliveredOn: "2026-08-05",
      today: "2026-12-27",
      privateSeller: false,
      items: [lamp],
      hasSavedStatutory: false,
      ...change,
    });
  it("counts two years from the delivery", () => {
    expect(estimate()).toMatchObject({ endsOn: "2028-08-05", easierProofUntil: "2027-08-05", over: false });
    expect(estimate({ deliveredOn: "2028-02-29", today: "2028-03-01" })?.endsOn).toBe("2030-02-28");
    expect(estimate({ today: "2028-08-06" })?.over).toBe(true);
  });
  it("adds one year after a repair, only for purchases from 31 July 2026 in Germany", () => {
    const repaired = { repairedOn: "2027-01-10" };
    expect(estimate(repaired)).toMatchObject({ endsOn: "2029-08-05", extended: true });
    expect(estimate({ ...repaired, orderedOn: "2026-07-30" })?.extended).toBe(false);
    expect(estimate({ ...repaired, country: "AT" })?.extended).toBe(false);
  });
  it("shows nothing when it would be a guess", () => {
    expect(estimate({ hasSavedStatutory: true })).toBeNull();
    expect(estimate({ privateSeller: true })).toBeNull();
    expect(estimate({ deliveredOn: null })).toBeNull();
    expect(estimate({ status: "shipped" })).toBeNull();
    for (const country of ["CH", "GB", "TR", "US", "LI"]) expect(estimate({ country }), country).toBeNull();
    expect(estimate({ items: [{ ...lamp, refundedQuantity: 1 }] })).toBeNull();
    expect(estimate({ items: [{ ...lamp, name: "iPhone 13 refurbished" }] })).toBeNull();
    expect(estimate({ items: [{ ...lamp, categorySlug: "groceries" }] })).toBeNull();
    expect(estimate({ items: [lamp, { ...lamp, refundedQuantity: 1 }] })?.onlySomeItems).toBe(true);
  });
});

describe("arrival", () => {
  const parcels = (status: string, ...shipments: string[]) => ({
    status,
    shipments: shipments.map((s) => ({ status: s })),
  });
  it("asks once every parcel is delivered", () => {
    expect(allArrived(parcels("shipped", "delivered", "delivered"))).toBe(true);
    expect(allArrived(parcels("shipped", "delivered", "in_transit"))).toBe(false);
    expect(allArrived(parcels("shipped"))).toBe(false);
    expect(allArrived(parcels("delivered", "delivered"))).toBe(false);
  });
  it("takes the day of the last delivery in the person's time zone", () => {
    const events = [
      { status: "delivered", at: "2026-12-20T23:30:00Z" },
      { status: "delivered", at: "2026-12-19T10:00:00Z" },
      { status: "in_transit", at: "2026-12-22T10:00:00Z" },
    ];
    expect(arrivalDay(events, "Europe/Berlin")).toBe("2026-12-21");
    expect(arrivalDay(events, "America/New_York")).toBe("2026-12-20");
    expect(arrivalDay([], "Europe/Berlin")).toBeNull();
  });
});

type AnswerOrder = Parameters<typeof answerFor>[0];
describe("what can I do now", () => {
  const today = "2026-12-27";
  const base = (change: Partial<AnswerOrder> = {}): AnswerOrder => ({
    status: "delivered",
    orderedOn: "2026-12-08",
    orderedOnKnown: true,
    deliveredOn: "2026-12-18",
    keptOn: null,
    openPieces: 2,
    returnWindow: getReturnWindow(order({ deliveredOn: change.deliveredOn ?? "2026-12-18" }), ctx(today)),
    withdrawalUntil: "2027-01-04",
    rights: null,
    currency: "EUR",
    retailer: { name: "Shop" },
    returns: [],
    refunds: [],
    shipments: [],
    ...change,
  });
  const at = (change: Partial<AnswerOrder> = {}) => answerFor(base(change), { today, locale: "de-DE", t });
  const back = (change: Partial<AnswerOrder["returns"][number]> = {}): AnswerOrder["returns"][number] => ({
    id: "r",
    status: "shipped",
    createdAt: "2026-12-19T10:00:00Z",
    declaredOn: null,
    shippedOn: "2026-12-20",
    askedOn: null,
    ...change,
  });
  const pending = (receivedMinor = 0) => [
    { returnId: "r", status: "pending" as const, expectedMinor: 5000, receivedMinor },
  ];

  it("asks whether that was all, and speaks up about parcels that do not come", () => {
    const parcel = (status: string, estimatedOn: string | null = null) => [{ status, estimatedOn }] as never[];
    expect(at({ status: "shipped", shipments: parcel("delivered") }).title).toBe("Ist damit alles angekommen?");
    expect(at({ status: "shipped", shipments: parcel("in_transit", "2026-12-24") }).situation).toBe("overdue");
    expect(at({ status: "shipped", shipments: parcel("in_transit", "2026-12-30") }).situation).toBe("arriving");
    expect(at({ status: "ordered", orderedOn: "2026-11-20" }).situation).toBe("overdue");
    expect(at({ status: "ordered", orderedOn: "2026-11-20", orderedOnKnown: false }).situation).toBe("arriving");
  });
  it("names the last day with its year, and the rest after a partial return", () => {
    expect(at()).toMatchObject({
      situation: "can_return",
      title: "Rückgabe möglich bis Montag, 4. Januar 2027.",
    });
    expect(at({ returns: [back()], refunds: pending(), openPieces: 1 }).title).toContain("Rückgabe für den Rest");
  });
  it("puts late money before a deadline that is still far away", () => {
    const late = back({ shippedOn: "2026-12-01" });
    expect(at({ returns: [late], refunds: pending() })).toMatchObject({ situation: "ask_for_money", returnId: "r" });
    expect(at({ returns: [back()], refunds: pending(4000), openPieces: 0 }).title).toContain("10,00");
    expect(at({ returns: [back()], refunds: pending(), openPieces: 0 }).situation).toBe("wait_for_money");
  });
  it("leads to the letter while a return is only planned", () => {
    const planned = back({ status: "initiated", shippedOn: null });
    expect(at({ returns: [planned], openPieces: 0 }).title).toContain("dass du widerrufst");
  });
  it("still has an answer 14 months later, for things kept and for private sellers", () => {
    const old = { deliveredOn: "2025-10-20", withdrawalUntil: "2025-11-03" };
    const rights = statutoryEstimate({
      country: "DE",
      status: "delivered",
      orderedOn: "2025-10-15",
      deliveredOn: "2025-10-20",
      today,
      privateSeller: false,
      items: [{ name: "Lampe", categorySlug: "home", quantity: 1, refundedQuantity: 0 }],
      hasSavedStatutory: false,
    });
    const answer = at({ ...old, rights });
    expect(answer.situation).toBe("has_rights");
    expect(answer.reason).toContain("20. Okt. 2027");
    expect(at({ keptOn: today }).situation).toBe("kept");
    const vinted = { ...unknownShop, sellers: "private" as const };
    expect(at({ returnWindow: getReturnWindow(order({ retailer: vinted }), ctx(today)) }).situation).toBe("ask_seller");
  });
});

describe("lifeline", () => {
  const life = (window: ReturnPolicyInput, today: string, warranties: never[] = []) => ({
    status: "delivered" as const,
    orderedOn: window.orderedOn,
    deliveredOn: window.deliveredOn,
    currency: "EUR",
    returns: [],
    refunds: [],
    shipments: [],
    warranties,
    returnWindow: getReturnWindow(window, ctx(today)),
  });
  const context = { today: "2026-12-27", locale: "de-DE", t };
  it("shows the year of a deadline next year", () => {
    const ikea = { name: "IKEA", windowDays: 365, basis: "order" };
    const bought = order({ orderedOn: "2026-12-27", deliveredOn: "2026-12-27", retailer: ikea });
    expect(orderHeadline(life(bought, "2026-12-27"), context).text).toContain("2027");
  });
  it("does not call the legal rights a guarantee", () => {
    const saved = [
      {
        id: "w",
        itemId: null,
        kind: "statutory",
        provider: null,
        startsOn: "2026-12-11",
        endsOn: "2028-12-11",
        notes: null,
      },
    ] as never[];
    const stage = buildLifeline(life(order({}), "2026-12-27", saved), context).at(-1)!;
    expect(stage.label).toBe("Gewährleistung");
  });
  it("never shows a stand-in as the order date", () => {
    const guess = { ...life(order({}), "2026-12-27"), orderedOnKnown: false };
    expect(buildLifeline(guess, context)[0]!.detail).toBe("Datum nicht angegeben");
  });
});
