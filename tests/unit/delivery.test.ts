import { describe, expect, it } from "vitest";
import { drive, isStill, lookFrom, pulled, release, standing, STREET, TOWN } from "@/features/street/motion";
import { eventText } from "@/features/tracking/carriers";
import { readDelivery } from "@/features/tracking/delivery";
import { translator } from "@/i18n/translate";

const here = { today: "2026-06-20", timezone: "Europe/Berlin" };
const event = (status: string, at: string, source: "user" | "carrier" = "carrier") => ({
  id: `${status}-${at}`,
  status,
  description: null,
  location: null,
  at,
  source,
});
const order = { status: "shipped", orderedOn: "2026-06-10", orderedOnKnown: true, deliveredOn: null };
const shipment = {
  status: "in_transit" as const,
  statusSource: "user" as const,
  estimatedOn: null,
  syncedAt: null,
  updatedAt: "2026-06-19T08:00:00Z",
  events: [],
};

describe("what is known about a delivery", () => {
  it("only calls an arrival confirmed", () => {
    const coming = readDelivery(
      { ...order, shipment: { ...shipment, statusSource: "carrier", estimatedOn: "2026-06-22" } },
      here,
    );
    expect(coming.date).toEqual({ kind: "estimated", day: "2026-06-22" });
    const there = readDelivery({ ...order, status: "delivered", deliveredOn: "2026-06-14", shipment }, here);
    expect(there).toMatchObject({
      stage: "delivered",
      date: { kind: "confirmed", day: "2026-06-14" },
      took: 4,
      lateDays: 0,
    });
    expect(readDelivery({ ...order, shipment }, here).date).toEqual({ kind: "none", day: null });
  });
  it("does not promise a day for a parcel that is there without one", () => {
    const facts = readDelivery(
      { ...order, shipment: { ...shipment, status: "delivered", estimatedOn: "2026-06-22" } },
      here,
    );
    expect(facts).toMatchObject({ stage: "delivered", date: { kind: "none" }, took: null });
  });
  it("counts the days it is late, from the day after", () => {
    const late = (estimatedOn: string) =>
      readDelivery({ ...order, shipment: { ...shipment, estimatedOn } }, here).lateDays;
    expect([late("2026-06-21"), late("2026-06-20"), late("2026-06-18")]).toEqual([0, 0, 2]);
  });
  it("marks a status as old after three days, unless the carrier was asked since", () => {
    const old = { ...shipment, events: [event("in_transit", "2026-06-16T08:00:00Z")] };
    expect(readDelivery({ ...order, shipment: old }, here).stale).toBe(true);
    expect(readDelivery({ ...order, shipment: { ...old, syncedAt: "2026-06-20T06:00:00Z" } }, here).stale).toBe(false);
    expect(
      readDelivery({ ...order, shipment: { ...old, events: [event("in_transit", "2026-06-17T08:00:00Z")] } }, here)
        .stale,
    ).toBe(false);
    expect(readDelivery({ ...order, status: "delivered", deliveredOn: "2026-06-16", shipment: old }, here).stale).toBe(
      false,
    );
  });
  it("tells the history oldest first and in the person's own time zone", () => {
    const events = [event("delivered", "2026-06-14T22:30:00Z"), event("in_transit", "2026-06-11T09:00:00Z")];
    const facts = readDelivery(
      { ...order, status: "delivered", deliveredOn: "2026-06-15", shipment: { ...shipment, events } },
      here,
    );
    expect(facts.steps.map((s) => [s.kind, s.day])).toEqual([
      ["ordered", "2026-06-10"],
      ["event", "2026-06-11"],
      ["event", "2026-06-15"],
    ]);
    expect(facts.reached.in_transit).toBe("2026-06-11");
  });
  it("leaves out an order date nobody gave, and handles an order without a parcel", () => {
    const facts = readDelivery({ ...order, status: "ordered", orderedOnKnown: false, shipment: null }, here);
    expect(facts).toMatchObject({
      stage: "ordered",
      steps: [],
      lastAt: null,
      stale: false,
      reached: { ordered: null },
    });
  });
  it("keeps the name of a status it does not know", () => {
    expect(eventText(translator("en"), { status: "customs_hold", description: null })).toBe(
      "Unknown status: customs_hold",
    );
    expect(eventText(translator("de"), { status: "in_transit", description: null })).toBe("Unterwegs");
  });
});

describe("the van", () => {
  const run = (from: number, to: number, step = drive) => {
    let m = standing(from);
    let furthest = from;
    let seconds = 0;
    while (!isStill(m, to) && seconds < 20) {
      m = step(m, to, 0.008, TOWN);
      furthest = Math.max(furthest, m.x);
      seconds += 0.008;
    }
    return { m, furthest, seconds };
  };
  it("stops where it belongs, without driving past", () => {
    const { m, furthest, seconds } = run(10, 54);
    expect(m.x).toBeCloseTo(54, 1);
    expect(furthest).toBeLessThan(54.05);
    expect(seconds).toBeLessThan(8);
  });
  it("shoots past its place once when it was pulled back", () => {
    const { m, furthest, seconds } = run(20, 27, release);
    expect(furthest).toBeGreaterThan(27.5);
    expect(m.x).toBeCloseTo(27, 1);
    expect(seconds).toBeLessThan(6);
  });
  it("gets harder to pull, and the camera stays on the street", () => {
    expect(pulled(-100)).toBeGreaterThan(-9.01);
    expect(Math.abs(pulled(-2))).toBeGreaterThan(1.7);
    expect([lookFrom(2, 30), lookFrom(107, 30), lookFrom(50, 30)]).toEqual([0, STREET.long - 30, 35]);
  });
});
