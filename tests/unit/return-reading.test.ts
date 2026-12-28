import { describe, expect, it } from "vitest";
import { sandLevels, shareLeft } from "@/features/returns/hourglass";
import { readReturn, readWindow, refundWords, termsAreFresh } from "@/features/returns/reading";
import { translator } from "@/i18n/translate";
import { addDays } from "@/lib/dates";

const today = "2026-12-28";
const day = (n: number) => addDays(today, n);
const context = { today, locale: "de-DE", t: translator("de") };

describe("the sand", () => {
  it("is full at the start, still there on the last day, and gone after it", () => {
    expect(shareLeft({ from: today, to: day(14) }, today)).toBe(1);
    expect(shareLeft({ from: day(-14), to: today }, today)).toBeCloseTo(1 / 15);
    expect(shareLeft({ from: day(-15), to: day(-1) }, today)).toBe(0);
    expect(shareLeft({ from: day(2), to: day(9) }, today)).toBe(1);
  });
  it("sinks above and rises below, without a step where the glass changes its shape", () => {
    const levels = Array.from({ length: 101 }, (_, i) => sandLevels(1 - i / 100));
    levels.slice(1).forEach((now, i) => {
      const before = levels[i]!;
      expect(now.top).toBeGreaterThan(before.top);
      expect(now.sunk).toBeLessThan(before.sunk);
    });
    expect(levels[0]).toEqual({ top: 449, sunk: 590 });
    expect(levels[100]).toEqual({ top: 1098, sunk: 0 });
    expect(sandLevels(0.2084).top).toBeCloseTo(sandLevels(0.2083).top, 0);
  });
});

const order = {
  deliveredOn: day(-11),
  orderedOn: day(-14),
  openPieces: 1,
  items: [{ quantity: 1 }] as never,
  withdrawalUntil: day(3),
  returnWindow: {
    state: "open",
    deadline: day(19),
    daysLeft: 19,
    basis: "retailer",
    estimated: true,
    explanation: "Warum",
  } as const,
};

describe("a purchase that can still go back", () => {
  it("names the day, the kind of date and what is left", () => {
    const reading = readWindow(order, context);
    expect(reading).toMatchObject({
      title: "Rückgabe möglich bis Samstag, 16. Januar 2027.",
      kind: "retailer",
      estimated: true,
      glass: { above: "noch 19 Tage", below: "11 Tage vorbei" },
    });
    expect(reading.glass.left).toBeCloseTo(20 / 31);
    expect(reading.part).toBeCloseTo(11 / 31);
  });
  it("speaks of the rest once a part went back, and of today on the last day", () =>
    expect(
      readWindow(
        { ...order, items: [{ quantity: 2 }] as never, returnWindow: { ...order.returnWindow, deadline: today } },
        context,
      ),
    ).toMatchObject({ title: "Den Rest kannst du nur noch heute zurückgeben.", glass: { above: "nur noch heute" } }));
});

type Record = Parameters<typeof readReturn>[0];
const record = (patch: Partial<Record>): Record => ({
  id: "r",
  status: "shipped",
  reason: null,
  notes: null,
  carrier: null,
  trackingNumber: null,
  declaredOn: null,
  shippedOn: day(-4),
  receivedOn: null,
  askedOn: null,
  createdAt: `${day(-5)}T10:00:00Z`,
  updatedAt: `${day(-4)}T10:00:00Z`,
  order: { id: "o", number: null, currency: "EUR", isSample: false, retailer: "Shop" },
  items: [{ id: "i", name: "Hemd", quantity: 1 }],
  refund: { status: "pending", expectedMinor: 5000, receivedMinor: 0, receivedOn: null },
  events: [],
  ...patch,
});
const read = (patch: Partial<Record>, facts = {}) => readReturn(record(patch), { ...order, ...facts }, context);

describe("a return", () => {
  const byLaw = { returnWindow: { deadline: day(3), basis: "withdrawal", estimated: true } };
  it("asks for the withdrawal first when only the law gives a period", () =>
    expect(read({ status: "initiated", shippedOn: null }, byLaw)).toMatchObject({
      situation: "declare",
      kind: "withdrawal",
      until: day(3),
      rank: 0,
      glass: { above: "noch 3 Tage" },
    }));
  it("counts 14 days for the parcel once the shop was told", () => {
    const reading = read({ status: "initiated", shippedOn: null, declaredOn: day(-2) }, byLaw);
    expect(reading).toMatchObject({ situation: "send", kind: "withdrawal", until: day(12) });
    expect(reading.stops[0]).toMatchObject({ name: "Widerrufen", reached: true });
  });
  it("leaves the glass empty when no period is known", () => {
    const none = { returnWindow: { deadline: null, basis: "unknown", estimated: true }, withdrawalUntil: null };
    expect(read({ status: "initiated", shippedOn: null }, none)).toMatchObject({
      kind: "unknown",
      until: null,
      glass: { left: null, above: null, below: null },
    });
  });
  it("calls the day of the money our estimate, never a promise of the shop", () =>
    expect(read({})).toMatchObject({ situation: "waiting", kind: "estimate", estimated: true, until: day(10) }));
  it("has no sand left once the money is late or something was missed", () => {
    expect(read({ shippedOn: day(-20) }).glass).toMatchObject({ left: 0, below: "6 Tage länger als üblich" });
    expect(
      read(
        { status: "initiated", shippedOn: null },
        { returnWindow: { deadline: day(-2), basis: "user", estimated: false }, withdrawalUntil: null },
      ).glass,
    ).toMatchObject({ left: 0, below: "2 Tage zu spät" });
  });
  it("shows only stations with days that were entered", () => {
    const { stops } = read({ status: "refund_pending", createdAt: `${today}T10:00:00Z` });
    expect(stops.map((s) => s.note)).toEqual([null, "24. Dez.", "Nicht eingetragen", "Offen"]);
    expect(stops.map((s) => s.reached)).toEqual([true, true, false, false]);
  });
});

describe("words about the money", () => {
  const words = (patch: Partial<Record>) => refundWords(record(patch), context);
  it("keep an inquiry, an announcement and an arrived refund apart", () => {
    expect(words({ status: "initiated" })).toContain("Noch nichts abgeschickt");
    expect(words({ askedOn: today })).toBe("Erwartet, vom Shop nicht bestätigt");
    expect(words({ status: "refund_pending" })).toBe("Vom Shop angekündigt, noch nicht da");
    expect(
      words({
        status: "refunded",
        refund: { status: "received", expectedMinor: 1, receivedMinor: 1, receivedOn: today },
      }),
    ).toBe("Angekommen am 28. Dez.");
  });
});

it("says when the terms of a shop were not checked lately", () => {
  expect(termsAreFresh(day(-2), today)).toBe(true);
  expect(termsAreFresh(day(-91), today)).toBe(false);
  expect(termsAreFresh(null, today)).toBe(false);
});
