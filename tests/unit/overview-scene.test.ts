import { describe, expect, it } from "vitest";
import { buildScene, type Item, type Scene } from "@/features/overview/scene";
import {
  arrangeSpending,
  arrangeStations,
  arrangeTime,
  atDay,
  reachOf,
  untilDay,
} from "@/features/overview/stage/arrange";
import { frame, parcelAt } from "@/features/overview/stage/camera";
import { project, type ParcelPose } from "@/features/overview/stage/painter";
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
const build = (orders: Order[], spending: SpendingOrder[] = []): Scene =>
  buildScene({
    orders,
    spending,
    documents: [],
    toReview: 0,
    answer: { first: "", second: null },
    today,
    locale: "de-DE",
    currency: "EUR",
    dayOf: (moment) => moment.slice(0, 10),
    t: translator("de"),
  });

describe("what the overview says about money", () => {
  it("names each currency and never adds two of them up", () => {
    const { money } = build([
      order("a", { refund: { expectedMinor: 1000 } }),
      order("b", { currency: "USD", refund: { expectedMinor: 2000 } }),
      order("c", { refund: { expectedMinor: 500 } }),
    ]).views;
    expect(plain(money.title)).toContain("15,00 € und 20,00 $");
  });
  it("counts only what is still open of a refund", () => {
    const { money } = build([order("a", { refund: { expectedMinor: 5000, receivedMinor: 2000 } })]).views;
    expect(plain(money.figure)).toBe("30,00 € fehlen");
  });
  it("splits a month into parts that add up to its total", () => {
    const { periods } = build([], [purchase("a"), purchase("b", { orderedOn: "2026-12-01", totalMinor: 1234 }), purchase("c", { orderedOn: "2026-12-31" })]); // prettier-ignore
    const [month] = periods;
    expect(month!.columns.map((c) => c.minor)).toEqual([1234, 0, 0, 10000]);
    expect(plain(month!.title)).toContain("112,34 €");
  });
  it("takes money that came back off, drops cancelled purchases and names other currencies", () => {
    const { periods } = build(
      [],
      [
        purchase("a", { refundedMinor: 2000 }),
        purchase("b", { status: "cancelled" }),
        purchase("c", { currency: "USD", totalMinor: 700 }),
        purchase("d", { orderedOn: "2026-11-02", totalMinor: 900 }),
      ],
    );
    expect(plain(periods[0]!.title)).toContain("30,00 €");
    expect(plain(periods[0]!.second)).toContain("20,00 €");
    expect(plain(periods[0]!.others)).toContain("7,00 $");
    expect(plain(periods[1]!.title)).toContain("39,00 €");
    for (const p of periods)
      for (const c of p.columns) expect(c.blocks.reduce((sum, b) => sum + b.minor, 0)).toBe(c.minor);
  });
  it("invents nothing for an account without purchases", () => {
    const { views, periods } = build([]);
    for (const view of Object.values(views)) expect(view.items).toEqual([]);
    expect(periods.flatMap((p) => p.columns).every((c) => c.minor === 0)).toBe(true);
  });
});

const item = (id: string, at: number | null, kind: "window" | "parcel" | "money" = "window", minor = 1000): Item => ({
  id, tone: "warning", label: "", spoken: "", amount: null, why: null,
  time: { start: null, end: at === null ? null : day(at), at, estimated: true, kind, later: "", minor, currency: "EUR" },
}); // prettier-ignore

describe("time that is moved ahead", () => {
  const items = [
    item("late", -3, "money"),
    item("a", 2),
    item("b", 5, "parcel"),
    item("c", 9, "money"),
    item("x", null),
  ];
  it("closes a window only once its last day is over", () => {
    expect(atDay(items[1]!, 2).over).toBe(false);
    expect(atDay(items[1]!, 3)).toEqual({ tone: "neutral", dull: 1, over: true });
    expect(atDay(items[2]!, 6)).toEqual({ tone: "danger", dull: 0, over: true });
    expect(atDay(items[4]!, 90).over).toBe(false);
  });
  it("counts what ends until then, without what was late already", () => {
    const until = untilDay(items, 10);
    expect([until.windows.count, until.parcels.count, until.money.count]).toEqual([1, 1, 1]);
    expect(untilDay(items, 0).windows.count).toBe(0);
  });
  it("reaches at least four weeks and at most a quarter of a year", () => {
    expect(reachOf([])).toBe(28);
    expect(reachOf([item("a", 700)])).toBe(90);
  });
});

describe("where the parcels stand", () => {
  const view = { ...build([]).views.next, items: [1, 2, 3, 4, 5, 6].map((n) => item(`p${n}`, n)) };
  it("has a parcel and a date for everything on the time line", () => {
    const { spots, signs } = arrangeTime(view, []);
    expect(spots.map((s) => s.id)).toEqual(view.items.map((i) => i.id));
    expect(signs.filter((s) => s.kind === "date")).toHaveLength(6);
  });
  it("says how many do not fit into a station", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ ...item(`p${i}`, 1), group: "g" }));
    const { spots, signs } = arrangeStations({ ...view, items: many, groups: [{ id: "g", name: "G", figure: "15" }] }, (n) => `${n}`); // prettier-ignore
    expect(spots.length + Number(signs.find((s) => s.kind === "more")!.text)).toBe(15);
  });
  it("draws a column as high as its amount, however many purchases it holds", () => {
    const spending = Array.from({ length: 40 }, (_, i) => purchase(`s${i}`, { totalMinor: 100 + i }));
    spending.push(purchase("other", { orderedOn: "2026-11-05", totalMinor: 2390 }));
    const { spots } = arrangeSpending(build([], spending).periods[1]!);
    const heights = new Map<number, number>();
    for (const s of spots) heights.set(s.x, (heights.get(s.x) ?? 0) + s.h * 2);
    const [november, december] = [...heights].sort(([a], [b]) => a - b).map(([, h]) => h);
    expect(november! / december!).toBeCloseTo(2390 / 4780, 5);
  });
  it("finds the parcel that is drawn under the pointer, and nothing beside it", () => {
    const { spots, extent } = arrangeTime(view, []);
    const [w, h] = [1000, 700];
    const cam = frame("time", extent, { left: 20, top: 150, right: 700, bottom: 600 }, w, h);
    const parcels = spots.map(
      (s) => ({ ...s, open: 0, size: 1, tape: [0, 0, 0], label: 0 }) as ParcelPose & { id: string },
    );
    for (const p of parcels) {
      const { x, y } = project(cam, [p.x, p.y + p.h, p.z + p.d], w, h);
      expect(parcelAt(cam, parcels, x, y, w, h, 0)?.id).toBe(p.id);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(700);
    }
    expect(parcelAt(cam, parcels, 980, 690, w, h, 0)).toBeNull();
  });
});
