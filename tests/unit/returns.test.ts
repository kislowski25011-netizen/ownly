import { describe, expect, it } from "vitest";
import { translator } from "@/i18n/translate";
import { buildLifeline, orderHeadline, type LifelineOrder } from "@/features/orders/lifeline";
import {
  getReturnWindow,
  RETURN_STATUSES,
  RETURN_TRANSITIONS,
  type ReturnPolicyInput,
  type SpecialPeriod,
} from "@/features/returns/lifecycle";

const t = translator("en");
const context = { today: "2026-06-10", country: "DE", reminderDays: 5, t };
const order = (change: Partial<ReturnPolicyInput> = {}): ReturnPolicyInput => ({
  status: "delivered",
  orderedOn: "2026-06-01",
  deliveredOn: "2026-06-05",
  returnDeadline: null,
  retailer: { name: "Shop", windowDays: 30, basis: "delivery" },
  ...change,
});

describe("return window", () => {
  it("prefers the date the user entered and does not call it an estimate", () => {
    const w = getReturnWindow(order({ returnDeadline: "2026-06-20" }), context);
    expect(w).toMatchObject({ state: "open", deadline: "2026-06-20", daysLeft: 10, basis: "user", estimated: false });
  });
  it("estimates from the shop's period, counted from delivery, dispatch or order", () => {
    expect(getReturnWindow(order(), context)).toMatchObject({
      deadline: "2026-07-05",
      basis: "retailer",
      estimated: true,
    });
    const shop = (basis: string) => ({ name: "Shop", windowDays: 30, basis });
    expect(getReturnWindow(order({ retailer: shop("order") }), context).deadline).toBe("2026-07-01");
    expect(getReturnWindow(order({ retailer: shop("dispatch") }), context).deadline).toBe("2026-07-01");
  });
  it("falls back to 14 days only where the EU withdrawal period applies", () => {
    const unknown = { name: "Shop", windowDays: null, basis: "delivery" };
    expect(getReturnWindow(order({ retailer: unknown }), context)).toMatchObject({
      deadline: "2026-06-19",
      basis: "withdrawal",
      estimated: true,
    });
    expect(getReturnWindow(order({ retailer: unknown }), { ...context, country: "US" })).toMatchObject({
      state: "unknown",
      deadline: null,
    });
    expect(getReturnWindow(order({ retailer: unknown }), { ...context, country: "CH" }).state).toBe("unknown");
  });
  it("uses the later date when a period from the order date ends before the withdrawal period", () => {
    const shop = { name: "Shop", windowDays: 30, basis: "order" };
    const late = { orderedOn: "2026-05-01", deliveredOn: "2026-05-28" };
    expect(getReturnWindow(order({ ...late, retailer: shop }), context)).toMatchObject({
      deadline: "2026-06-11",
      basis: "withdrawal",
    });
    const passed = { deadline: "2026-05-31", state: "passed", basis: "retailer" };
    expect(getReturnWindow(order({ ...late, retailer: shop }), { ...context, country: "US" })).toMatchObject(passed);
    // A rule the person saved cannot take away the days the law gives either (section 361 BGB).
    expect(getReturnWindow(order({ ...late, retailer: { ...shop, own: true } }), context)).toMatchObject({
      deadline: "2026-06-11",
      basis: "withdrawal",
    });
  });
  it("applies a longer period only to orders or deliveries inside its dates", () => {
    const deadline = (special: SpecialPeriod, change: Partial<ReturnPolicyInput> = {}) =>
      getReturnWindow(
        order({ ...change, retailer: { name: "Shop", windowDays: 30, basis: "delivery", special: [special] } }),
        context,
      ).deadline;
    const dates = { from: "2026-06-01", to: "2026-06-04" };
    const until = { ...dates, countedOn: "order", until: "2026-08-01", days: null } as const;
    expect(deadline(until)).toBe("2026-08-01");
    expect(deadline(until, { orderedOn: "2026-05-31" })).toBe("2026-07-05");
    expect(deadline({ ...until, countedOn: "delivery" })).toBe("2026-07-05");
    expect(deadline({ ...until, countedOn: "delivery" }, { deliveredOn: "2026-06-04" })).toBe("2026-08-01");
    // The end of an extension never shortens the normal period.
    expect(deadline({ ...until, until: "2026-06-20" })).toBe("2026-07-05");
    expect(deadline({ ...until, until: null, days: 60 })).toBe("2026-08-04");
    expect(deadline(until, { deliveredOn: null, status: "shipped" })).toBeNull();
  });
  it("waits for the delivery before the clock starts", () => {
    expect(getReturnWindow(order({ status: "shipped", deliveredOn: null }), context)).toMatchObject({
      state: "waiting",
      deadline: null,
    });
  });
  it("changes from due soon to passed exactly after the last day", () => {
    const at = (today: string) => getReturnWindow(order(), { ...context, today });
    expect(at("2026-06-29").state).toBe("open");
    expect(at("2026-06-30").state).toBe("due_soon");
    expect(at("2026-07-05")).toMatchObject({ state: "due_soon", daysLeft: 0 });
    expect(at("2026-07-06").state).toBe("passed");
  });
  it("has nothing to return after a cancellation", () =>
    expect(getReturnWindow(order({ status: "cancelled" }), context).state).toBe("none"));
});

describe("return lifecycle", () => {
  it("never leaves closed and always offers a way to close an open return", () => {
    expect(RETURN_TRANSITIONS.closed).toEqual([]);
    for (const status of RETURN_STATUSES.filter((s) => s !== "closed"))
      expect(RETURN_TRANSITIONS[status]).toContain("closed");
  });
  it("cannot go from not sent to refunded", () => expect(RETURN_TRANSITIONS.initiated).not.toContain("refunded"));
});

describe("lifeline", () => {
  const c = (today: string) => ({ today, locale: "en-GB", t });
  /** One jacket, ordered on 1 March and delivered on 5 March, seen on some day. */
  function jacket(today: string, returned?: "initiated" | "shipped" | "refunded"): LifelineOrder {
    const base = { status: "delivered", orderedOn: "2027-03-01", deliveredOn: "2027-03-05" };
    return {
      ...base,
      status: "delivered",
      currency: "EUR",
      returnWindow: getReturnWindow(order(base), { ...context, today }),
      shipments: [],
      returns: returned ? [{ id: "r", status: returned, createdAt: "2027-03-05" }] : [],
      refunds: returned
        ? [
            {
              returnId: "r",
              status: returned === "refunded" ? "received" : "pending",
              expectedMinor: 8990,
              receivedMinor: returned === "refunded" ? 8990 : 0,
              receivedOn: returned === "refunded" ? today : null,
            },
          ]
        : [],
      warranties: [],
    };
  }
  it("adds return and refund stages only when something goes back", () => {
    const keys = (o: LifelineOrder, today: string) => buildLifeline(o, c(today)).map((s) => s.key);
    const kept = jacket("2027-04-01");
    const back = jacket("2027-03-26", "shipped");
    expect(keys(kept, "2027-04-01")).toEqual(["ordered", "delivered", "return", "warranty"]);
    expect(keys(back, "2027-03-26")).toEqual(["ordered", "delivered", "return", "refund", "warranty"]);
    expect(orderHeadline(kept, c("2027-04-01"))).toEqual({ text: "3 days left to return", tone: "warning" });
    expect(orderHeadline(back, c("2027-03-26")).text).toBe("Waiting for refund");
    expect(orderHeadline(jacket("2027-03-30", "refunded"), c("2027-03-30")).text).toBe("Refunded");
  });
  it("only fills a line between two known days", () => {
    for (const today of ["2027-03-05", "2027-04-04", "2027-05-01", "2029-06-01"])
      for (const returned of [undefined, "initiated", "shipped", "refunded"] as const)
        for (const stage of buildLifeline(jacket(today, returned), c(today))) {
          if (stage.line) expect([stage.state, Boolean(stage.start), Boolean(stage.end)]).toEqual(["now", true, true]);
        }
  });
});
