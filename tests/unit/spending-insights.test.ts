import { describe, expect, it } from "vitest";
import { translator } from "@/i18n/translate";
import { buildInsights, buildNotices, type NoticeInput } from "@/features/insights/insights";
import {
  activeBudget,
  allocate,
  monthBudget,
  otherCurrencies,
  spendByCategory,
  spendByMonth,
  totalSpend,
  type Budget,
  type SpendingOrder,
} from "@/features/spending/calculations";

const buy = (orderedOn: string, totalMinor: number, change: Partial<SpendingOrder> = {}): SpendingOrder => ({
  id: orderedOn + totalMinor,
  orderedOn,
  currency: "EUR",
  status: "delivered",
  totalMinor,
  refundedMinor: 0,
  retailer: "Shop",
  items: [{ categoryId: "a", lineMinor: totalMinor }],
  ...change,
});
const june = { start: "2026-06-01", end: "2026-06-30" };

describe("spending", () => {
  it("subtracts refunds, skips cancelled orders and keeps currencies apart", () => {
    const orders = [
      buy("2026-06-01", 10000, { refundedMinor: 4000 }),
      buy("2026-06-30", 500),
      buy("2026-07-01", 999),
      buy("2026-06-10", 7777, { status: "cancelled" }),
      buy("2026-06-12", 2000, { currency: "CHF" }),
    ];
    expect(totalSpend(orders, june, "EUR")).toBe(6500);
    expect(otherCurrencies(orders, june, "EUR")).toEqual([{ currency: "CHF", minor: 2000 }]);
    expect(spendByMonth(orders, "2026-07", 2, "EUR")).toEqual([
      { month: "2026-06", minor: 6500 },
      { month: "2026-07", minor: 999 },
    ]);
  });
  it("splits shared costs without losing a cent", () => {
    expect(allocate(100, [1, 1, 1]).reduce((a, b) => a + b)).toBe(100);
    expect(allocate(10, [0, 0])).toEqual([0, 0]);
    const order = buy("2026-06-05", 10001, {
      items: [
        { categoryId: "a", lineMinor: 3333 },
        { categoryId: "b", lineMinor: 3333 },
        { categoryId: null, lineMinor: 3333 },
      ],
    });
    expect(spendByCategory([order], june, "EUR").reduce((s, c) => s + c.minor, 0)).toBe(10001);
  });
});

describe("budgets", () => {
  const monthly: Budget = {
    id: "m",
    label: null,
    month: null,
    startsOn: null,
    endsOn: null,
    amountMinor: 30000,
    currency: "EUR",
  };
  const ramadan: Budget = {
    id: "r",
    label: "Ramadan",
    month: null,
    startsOn: "2027-02-08",
    endsOn: "2027-03-09",
    amountMinor: 15000,
    currency: "EUR",
  };
  const orders = [buy("2027-02-07", 5000), buy("2027-02-20", 4000), buy("2027-03-05", 2000)];
  it("runs a period across two months, then returns to the monthly budget", () => {
    expect(activeBudget([monthly, ramadan], orders, "2027-02-07")).toMatchObject({
      budget: { id: "m" },
      spentMinor: 9000,
    });
    expect(activeBudget([monthly, ramadan], orders, "2027-03-05")).toMatchObject({
      budget: { id: "r" },
      spentMinor: 6000,
      remainingMinor: 9000,
    });
    expect(activeBudget([monthly, ramadan], orders, "2027-03-10")?.budget.id).toBe("m");
  });
  it("lets one month have its own amount", () => {
    const january: Budget = {
      id: "j",
      label: "January 2027",
      month: "2027-01",
      startsOn: "2027-01-01",
      endsOn: "2027-01-31",
      amountMinor: 25000,
      currency: "EUR",
    };
    expect(monthBudget([monthly, january], [], "2027-01")?.budget.amountMinor).toBe(25000);
    expect(monthBudget([monthly, january], [], "2027-02")?.budget.amountMinor).toBe(30000);
    expect(monthBudget([], [], "2027-02")).toBeNull();
  });
  it("handles a zero budget without dividing by zero", () =>
    expect(activeBudget([{ ...monthly, amountMinor: 0 }], orders, "2027-02-07")?.ratio).toBe(1));
});

const money = (minor: number, currency: string) => `${minor / 100} ${currency}`;
const noticeOrder = (change: Partial<NoticeInput["orders"][number]> = {}): NoticeInput["orders"][number] => ({
  id: "o",
  title: "Shirt",
  status: "delivered",
  retailer: { name: "Shop" },
  orderedOn: "2026-06-01",
  openPieces: 1,
  keptOn: null,
  withdrawalUntil: null,
  returns: [],
  shipments: [],
  refunds: [],
  currency: "EUR",
  returnWindow: {
    state: "due_soon",
    deadline: "2026-06-12",
    daysLeft: 2,
    basis: "retailer",
    estimated: true,
    explanation: "",
  },
  ...change,
});
const sentBack = (change: Partial<NoticeInput["returns"][number]> = {}): NoticeInput["returns"][number] => ({
  id: "r",
  status: "shipped",
  declaredOn: null,
  shippedOn: null,
  askedOn: null,
  order: { retailer: "Shop" },
  ...change,
});
const notices = (change: Partial<NoticeInput>) =>
  buildNotices({
    today: "2026-06-10",
    orders: [],
    returns: [],
    budget: null,
    documentsToReview: [],
    money,
    day: (d) => d,
    t: translator("en"),
    ...change,
  });

describe("notices", () => {
  it("warns about a deadline, and stops once everything is in a return or the person keeps it", () => {
    expect(notices({ orders: [noticeOrder()] })).toMatchObject([
      { kind: "return_deadline", urgency: "high", detail: "Shop, 2026-06-12 (estimated)" },
    ]);
    const returns = [{ id: "r", status: "shipped" as const }];
    expect(notices({ orders: [noticeOrder({ returns, openPieces: 0 })] })).toEqual([]);
    expect(notices({ orders: [noticeOrder({ keptOn: "2026-06-09" })] })).toEqual([]);
    expect(notices({ orders: [noticeOrder({ returns })] })[0]!.title).toBe(
      "Rest of your Shop order: return window ends in 2 days",
    );
  });
  it("asks about a refund only after two weeks", () => {
    const at = (shippedOn: string) =>
      notices({
        orders: [
          noticeOrder({
            openPieces: 0,
            returns: [{ id: "r", status: "shipped" }],
            refunds: [{ returnId: "r", status: "pending", expectedMinor: 4995, receivedMinor: 0 }],
          }),
        ],
        returns: [sentBack({ shippedOn })],
      });
    expect(at("2026-05-27")).toEqual([]);
    expect(at("2026-05-26")[0]).toMatchObject({ kind: "refund", title: "49.95 EUR from Shop is still open" });
  });
  it("speaks up again two weeks after the person asked, or at once when less arrived", () => {
    const at = (change: Partial<NoticeInput["returns"][number]>, receivedMinor = 0) =>
      notices({
        orders: [
          noticeOrder({
            openPieces: 0,
            returns: [{ id: "r", status: "shipped" }],
            refunds: [{ returnId: "r", status: "pending", expectedMinor: 5000, receivedMinor }],
          }),
        ],
        returns: [sentBack({ shippedOn: "2026-05-01", ...change })],
      });
    expect(at({ askedOn: "2026-05-27" })).toEqual([]);
    expect(at({ askedOn: "2026-05-26" })[0]!.key).toBe("refund:r@2026-05-26:2");
    expect(at({ shippedOn: "2026-06-08" }, 4000)[0]!.title).toBe("10 EUR from Shop is still open");
  });
  it("asks about orders that never arrived, but not when the order date is only a stand-in", () => {
    const at = (orderedOn: string, orderedOnKnown = true) =>
      notices({
        orders: [
          noticeOrder({
            status: "ordered",
            orderedOn,
            orderedOnKnown,
            returnWindow: { ...noticeOrder().returnWindow, state: "waiting" },
          }),
        ],
      }).map((n) => n.title);
    expect(at("2026-05-27")).toEqual([]);
    expect(at("2026-05-26")).toEqual(["Has Shirt arrived? It was ordered 15 days ago"]);
    expect(at("2026-05-10")).toEqual(["Shirt has not arrived after 31 days"]);
    expect(at("2026-05-10", false)).toEqual([]);
  });
  it("asks whether that was all once every parcel is delivered", () => {
    const parcels = (...statuses: string[]) =>
      notices({
        orders: [
          noticeOrder({
            status: "shipped",
            returnWindow: { ...noticeOrder().returnWindow, state: "waiting" },
            shipments: statuses.map((status, i) => ({ id: `s${i}`, status, estimatedOn: null })),
          }),
        ],
      }).map((n) => n.title);
    expect(parcels("delivered", "delivered")).toEqual(["Has everything from Shop arrived?"]);
    expect(parcels("delivered", "in_transit")).toEqual([]);
  });
  it("says that a withdrawal has to be declared, not just sent", () => {
    const window = { ...noticeOrder().returnWindow, basis: "withdrawal" as const };
    const at = (declaredOn: string | null) =>
      notices({
        orders: [
          noticeOrder({
            openPieces: 0,
            returnWindow: window,
            withdrawalUntil: "2026-06-12",
            returns: [{ id: "r", status: "initiated" }],
          }),
        ],
        returns: [sentBack({ status: "initiated", declaredOn })],
      })[0];
    expect(at(null)).toMatchObject({ title: "Tell Shop that you are withdrawing", date: "2026-06-12" });
    expect(at("2026-06-08")).toMatchObject({ title: "Send your return to Shop", date: "2026-06-22" });
  });
  it("reports late and problem parcels, but not delivered ones", () => {
    const parcel = (status: string, order = "shipped") =>
      notices({
        orders: [
          noticeOrder({
            status: order,
            returnWindow: { ...noticeOrder().returnWindow, state: "waiting" },
            shipments: [{ id: "s", status, estimatedOn: "2026-06-08" }],
          }),
        ],
      });
    expect(parcel("in_transit")[0].title).toContain("2 days past");
    expect(parcel("problem")[0].urgency).toBe("high");
    // All parcels are there: that is a question, not a late delivery. Once answered, it is quiet.
    expect(parcel("delivered").map((n) => n.title)).toEqual(["Has everything from Shop arrived?"]);
    expect(parcel("in_transit", "delivered")).toEqual([]);
  });
});

describe("insights", () => {
  const base = {
    month: "2026-06",
    currency: "EUR",
    today: "2026-06-30",
    categoryName: () => "Fashion",
    categories: [],
    money,
    deliveredWithoutInvoice: 0,
    recentProducts: [],
    t: translator("en"),
  };
  it("says nothing without data", () => expect(buildInsights({ ...base, orders: [] })).toEqual([]));
  it("compares with the usual month only when three full months exist", () => {
    const history = [
      buy("2026-03-05", 10000),
      buy("2026-04-05", 10000),
      buy("2026-05-05", 10000),
      buy("2026-06-05", 15000),
    ];
    expect(buildInsights({ ...base, orders: history })[0]).toMatchObject({
      id: "trend",
      text: "You have spent 50% more than in your usual month.",
    });
    expect(buildInsights({ ...base, orders: history.slice(1) }).some((i) => i.id === "trend")).toBe(false);
  });
  it("spots a repeated product regardless of case", () =>
    expect(buildInsights({ ...base, orders: [], recentProducts: ["Coffee", "coffee ", "Tea"] })[0].id).toBe("repeat"));
});
