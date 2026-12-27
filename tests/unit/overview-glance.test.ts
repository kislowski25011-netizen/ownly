import { describe, expect, it } from "vitest";
import { buildGlance, type Glance } from "@/features/overview/glance";
import type { Order } from "@/features/orders/queries";
import type { SpendingOrder } from "@/features/spending/calculations";
import { translator } from "@/i18n/translate";
import { addDays } from "@/lib/dates";

const today = "2026-12-27";
const day = (n: number) => addDays(today, n);
const plain = (text: string | null) => text?.replace(/\s/g, " ") ?? null;

const purchase = (id: string, change: Partial<SpendingOrder> = {}): SpendingOrder => ({
  id,
  orderedOn: day(-2),
  currency: "EUR",
  status: "delivered",
  totalMinor: 5000,
  refundedMinor: 0,
  retailer: "Laden",
  items: [],
  ...change,
});
type Refund = { expectedMinor: number; receivedMinor?: number; receivedOn?: string };
function order(id: string, change: { currency?: string; status?: string; due?: string | null; refund?: Refund } = {}) {
  const status = change.status ?? "delivered";
  const returned = change.refund;
  return {
    id,
    title: `Ware ${id}`,
    status,
    orderedOn: day(-10),
    orderedOnKnown: true,
    deliveredOn: status === "delivered" ? day(-3) : null,
    keptOn: null,
    withdrawalUntil: null,
    returnWindow: { deadline: change.due === undefined ? day(4) : change.due, state: "open", estimated: true, explanation: "Geschätzt", daysLeft: 4 }, // prettier-ignore
    currency: change.currency ?? "EUR",
    totalMinor: 5000,
    openPieces: returned ? 0 : 1,
    items: [],
    retailer: { name: "Laden" },
    shipments: [],
    documents: [],
    warranties: [],
    returns: returned ? [{ id: `r-${id}`, status: "shipped", createdAt: day(-6), shippedOn: day(-6), declaredOn: null, askedOn: null }] : [], // prettier-ignore
    refunds: returned
      ? [{ id: `f-${id}`, returnId: `r-${id}`, status: "pending", receivedMinor: 0, receivedOn: null, ...returned }]
      : [],
  } as unknown as Order;
}
const build = (orders: Order[], spending: SpendingOrder[] = []): Glance =>
  buildGlance({
    orders,
    spending,
    document: null,
    today,
    locale: "de-DE",
    currency: "EUR",
    dayOf: (moment) => moment.slice(0, 10),
    t: translator("de"),
  });

describe("the figures of the overview", () => {
  it("names each currency and never adds two of them up", () => {
    const { money } = build([
      order("a", { refund: { expectedMinor: 1000 } }),
      order("b", { currency: "USD", refund: { expectedMinor: 2000 } }),
      order("c", { refund: { expectedMinor: 500 } }),
    ]);
    expect(plain(money.figure)).toBe("15,00 € und 20,00 $");
    expect(money.text).toBe("Aus 3 Rücksendungen.");
  });
  it("counts only what is still open of a refund, and names the shop when it is one", () => {
    const { money } = build([order("a", { refund: { expectedMinor: 5000, receivedMinor: 2000 } })]);
    expect(plain(money.figure)).toBe("30,00 €");
    expect(money.text).toMatch(/^Laden: Geld /);
    expect(money.more).toBe("Geschätzt: 14 Tage nach dem Absenden.");
  });
  it("says how many deliveries are open and that no date is known", () => {
    const { deliveries } = build([order("a", { status: "ordered" }), order("b", { status: "shipped" }), order("c")]);
    expect(deliveries).toMatchObject({ figure: "2", text: "Ein Datum ist noch nicht bekannt." });
  });
  it("splits a month into parts that add up to its total", () => {
    const [month] = build([], [purchase("a"), purchase("b", { orderedOn: "2026-12-01", totalMinor: 1234 }), purchase("c", { orderedOn: "2026-12-31" })]).periods; // prettier-ignore
    expect(month!.columns.map((c) => plain(c.amount))).toEqual(["12,34 €", "0,00 €", "0,00 €", "100,00 €"]);
    expect(month!.columns.map((c) => c.share)).toEqual([0.1234, 0, 0, 1]);
    expect(plain(month!.total)).toBe("112,34 €");
  });
  it("takes money that came back off, drops cancelled purchases and names other currencies", () => {
    const [month, quarter] = build(
      [],
      [
        purchase("a", { refundedMinor: 2000 }),
        purchase("b", { status: "cancelled" }),
        purchase("c", { currency: "USD", totalMinor: 700 }),
        purchase("d", { orderedOn: "2026-11-02", totalMinor: 900 }),
      ],
    ).periods;
    expect(plain(month!.total)).toBe("30,00 €");
    expect(plain(month!.notes.join(" "))).toBe("20,00 € Erstattung sind schon abgezogen. Nicht dabei: 7,00 $");
    expect(plain(quarter!.total)).toBe("39,00 €");
  });
  it("shows the last thing that happened, never one that lies ahead", () => {
    const { latest } = build([{ ...order("a"), deliveredOn: day(2) } as Order]);
    expect(latest).toMatchObject({ text: "Ware a: Bestellt", href: "/orders/a" });
  });
  it("invents nothing for an account without purchases", () => {
    const { deliveries, money, periods, latest } = build([]);
    expect([deliveries.figure, money.figure, latest]).toEqual(["0", "Nichts offen", null]);
    expect(periods.flatMap((p) => p.columns).every((c) => c.share === 0)).toBe(true);
  });
});
