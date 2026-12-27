import { describe, expect, it } from "vitest";
import { buildAnswer, type OverviewOrder } from "@/features/insights/answer";
import { buildNotices } from "@/features/insights/insights";
import { waitingWithoutParcel, orderRows, returnRows } from "@/features/overview/horizon";
import { buildLifeline, orderHeadline } from "@/features/orders/lifeline";
import { nextEvent, valueOfRest } from "@/features/orders/next-event";
import { getReturnWindow, withdrawalEnd } from "@/features/returns/lifecycle";
import { translator } from "@/i18n/translate";
import { addDays } from "@/lib/dates";
import { formatNear } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { drawHorizon, drawWhole, horizonWeeks } from "@/lib/timeline";

/** A Sunday. Thursday is New Year's Eve, so next week already has another year. */
const today = "2026-12-27";
const day = (n: number) => addDays(today, n);
const space = (text: string | null) => text?.replace(/\s/g, " ") ?? null;

type Change = {
  id?: string;
  title?: string;
  shop?: string;
  windowDays?: number | null;
  sellers?: "shop" | "mixed" | "private";
  country?: string;
  status?: OverviewOrder["status"];
  ordered?: number;
  delivered?: number | null;
  returnDeadline?: string | null;
  currency?: string;
  total?: number;
  keptOn?: string | null;
  parcels?: { status: string; estimatedOn: string | null }[];
  returned?: Partial<Omit<OverviewOrder["returns"][number], "status">> & { status: string; received?: number };
};
/** An order the way queries.ts builds it, with the app's own deadline rules. */
function order(change: Change = {}) {
  const status = change.status ?? "delivered";
  const facts = {
    status,
    orderedOn: day(change.ordered ?? -10),
    deliveredOn: status === "delivered" ? day(change.delivered ?? -5) : null,
    returnDeadline: change.returnDeadline ?? null,
    retailer: {
      name: change.shop ?? "Zalando",
      windowDays: change.windowDays === undefined ? 30 : change.windowDays,
      basis: "delivery",
      sellers: change.sellers ?? ("shop" as const),
    },
  };
  const total = change.total ?? 6490;
  const r = change.returned;
  return {
    id: change.id ?? "o",
    title: change.title ?? "Leinenhemd",
    status,
    orderedOn: facts.orderedOn,
    orderedOnKnown: true,
    deliveredOn: facts.deliveredOn,
    keptOn: change.keptOn ?? null,
    withdrawalUntil: withdrawalEnd(facts, change.country ?? "DE"),
    returnWindow: getReturnWindow(facts, {
      today,
      country: change.country ?? "DE",
      reminderDays: 5,
      t: translator("de"),
    }),
    currency: change.currency ?? "EUR",
    totalMinor: total,
    openPieces: r ? 0 : 1,
    retailer: { name: facts.retailer.name },
    shipments: (change.parcels ?? []).map((p, i) => ({ id: `s${i}`, ...p })) as never[],
    warranties: [],
    returns: r
      ? [
          {
            id: `r-${change.id}`,
            createdAt: facts.orderedOn,
            declaredOn: null,
            shippedOn: null,
            askedOn: null,
            ...r,
            status: r.status as "shipped",
          },
        ]
      : [],
    refunds: r
      ? [
          {
            returnId: `r-${change.id}`,
            status: "pending" as const,
            expectedMinor: total,
            receivedMinor: r.received ?? 0,
            receivedOn: null,
          },
        ]
      : [],
  };
}
type TestOrder = ReturnType<typeof order>;

function answer(orders: TestOrder[], hidden: string[] = [], language: "de" | "en" = "de") {
  const t = translator(language);
  const notices = buildNotices({
    today,
    orders,
    returns: orders.flatMap((o) => o.returns.map((r) => ({ ...r, id: r.id, order: { retailer: o.retailer.name } }))),
    budget: null,
    documentsToReview: [{ id: "d", title: "Rechnung" }],
    money: (minor, currency) => formatMoney(minor, currency, "de-DE"),
    day: (d) => d,
    t,
  });
  const locale = language === "de" ? "de-DE" : "en-DE";
  const result = buildAnswer({ notices, hidden: new Set(hidden), orders, today, locale, t });
  return { ...result, first: space(result.first)!, second: space(result.second), reason: space(result.reason) };
}
const lateMoney = (change: Change = {}) =>
  order({
    id: "late",
    title: "Regenjacke",
    shop: "About You",
    total: 8990,
    ...change,
    returned: { status: "shipped", shippedOn: day(-17), ...change.returned },
  });

describe("the sentence on the overview", () => {
  it("starts with money that is late, then says which windows end", () => {
    const a = answer([
      lateMoney(),
      order({ id: "a", delivered: -27 }),
      order({ id: "b", shop: "MediaMarkt", returnDeadline: day(4), total: 17900 }),
    ]);
    expect(a.first).toBe("89,90 € von About You fehlen noch.");
    expect(a.second).toBe("Bis Donnerstag enden zwei Rückgabefristen über 243,90 €.");
    expect(a.reason).toContain("Einige Daten sind geschätzt.");
    expect(a.action).toMatchObject({ type: "ask_for_money", returnId: "r-late" });
  });
  it("never adds up two currencies, and says nothing about an amount then", () => {
    const a = answer([order({ id: "a", delivered: -27 }), order({ id: "b", delivered: -27, currency: "CHF" })]);
    expect(a.first).toBe("Bis Mittwoch enden zwei Rückgabefristen.");
    const refunds = answer([lateMoney(), lateMoney({ id: "late2", currency: "CHF" })]);
    expect(refunds.first).toBe("Das Geld aus zwei Rücksendungen fehlt noch.");
  });
  it("says nothing is due only when that is true", () => {
    expect(answer([order()])).toMatchObject({
      first: "Heute ist nichts fällig.",
      second: "Bis 21. Januar 2027 kannst du noch 64,90 € zurückgeben.",
      action: null,
    });
    expect(answer([order({ delivered: -80, ordered: -90 })]).second).toBe("Gerade läuft keine Rückgabefrist.");
  });
  it("does not claim it either when the person put the warning away", () => {
    const late = lateMoney();
    const { keys } = answer([late]);
    expect(keys).toHaveLength(1);
    expect(answer([late], keys).first).toBe("Sonst ist heute nichts fällig.");
  });
  it("names orders whose return date nobody knows", () => {
    const unknown = order({ sellers: "private", windowDays: null });
    const a = answer([unknown]);
    expect(a.gap?.text).toBe("Bei einer Bestellung fehlt das Rückgabedatum.");
    expect(a.second).toBe("Gerade läuft keine bekannte Rückgabefrist.");
    expect(answer([order({ sellers: "private", windowDays: null, delivered: -200, ordered: -210 })]).gap).toBeNull();
    expect(answer([{ ...unknown, keptOn: today }]).gap).toBeNull();
  });
  it("speaks of today and tomorrow, and of a date further away", () => {
    const at = (n: number) => answer([order({ returnDeadline: day(n) })]).first;
    expect(at(0)).toBe("Heute ist der letzte Tag, um 64,90 € zurückzugeben.");
    expect(at(1)).toBe("Bis morgen kannst du noch 64,90 € zurückgeben.");
    expect(at(4)).toBe("Bis Donnerstag kannst du noch 64,90 € zurückgeben.");
    expect(answer([order({ returnDeadline: day(4) })]).reason).toBe("Leinenhemd, Zalando.");
    expect(answer([order({ returnDeadline: day(4) })], [], "en").first).toBe(
      "You can still return 64,90 € until Thursday.",
    );
  });
  it("puts a return that has to be sent before a delivery", () => {
    const send = order({ id: "x", delivered: -27, returned: { status: "initiated" } });
    const pickup = order({ id: "y", status: "shipped", parcels: [{ status: "ready_for_pickup", estimatedOn: null }] });
    const a = answer([pickup, send]);
    expect(a.first).toBe("Schick die Rücksendung an Zalando bis Mittwoch ab.");
    expect(a.second).toBe("Zur Abholung bereit: Leinenhemd.");
    expect(a.reason).toBe("Das Datum ist geschätzt.");
  });
  it("says that a withdrawal has to be declared", () => {
    const o = order({ windowDays: null, returned: { status: "initiated" } });
    expect(answer([o]).first).toMatch(/^Sag Zalando bis .*, dass du widerrufst\.$/);
  });
  it("keeps budget and documents out of the headline", () => expect(answer([order()]).rest).toEqual([]));
});

describe("the horizon", () => {
  const point = (n: number) => drawHorizon({ start: day(-30), end: day(n) }, today);
  it("puts today at a fifth and every day where it belongs", () => {
    expect(point(-7).point).toBe(0);
    expect(point(-3)).toMatchObject({ late: true, today: 20, rest: { to: 20 } });
    expect(point(0)).toMatchObject({ point: 20, rest: null, late: false });
    expect(point(4).point).toBeCloseTo(31.43, 1);
    expect(point(28).point).toBe(100);
  });
  it("runs to the edge without a point when the end is further away", () =>
    expect(point(340)).toMatchObject({ point: null, rest: { from: 20, to: 100 } }));
  it("fills nothing without a date", () =>
    expect(drawHorizon({ start: null, end: null }, today)).toEqual({
      today: 20,
      passed: null,
      rest: null,
      unknown: { from: 20, to: 100 },
      point: null,
      late: false,
    }));
  it("labels Mondays that are not too close to today", () =>
    expect(
      horizonWeeks(today)
        .filter((w) => w.labelled)
        .map((w) => w.date),
    ).toEqual(["2027-01-04", "2027-01-11", "2027-01-18"]));
  it("shows the next dated thing of each purchase, in the order of the dates", () => {
    const context = { today, locale: "de-DE", t: translator("de") };
    const rows = orderRows(
      [
        order({ id: "ikea", returnDeadline: day(360) }),
        order({ id: "shirt", delivered: -27 }),
        lateMoney(),
        order({ id: "parcel", status: "shipped", parcels: [{ status: "in_transit", estimatedOn: day(2) }] }),
        order({ id: "none", status: "ordered" }),
        order({ id: "over", delivered: -80, ordered: -90 }),
      ],
      context,
    );
    expect(rows.map((r) => [r.id, r.label, r.tone, r.estimated])).toEqual([
      ["late", "Geld seit Do, 24. Dez. erwartet", "danger", true],
      ["parcel", "Paket kommt Di, 29. Dez.", "transit", false],
      ["shirt", "Rückgabe bis Mi, 30. Dez.", "warning", true],
      ["ikea", "Rückgabe bis 22. Dez. 2027", "accent", false],
      ["none", "Noch kein Liefertermin", "transit", false],
    ]);
    expect(rows[2]!.spoken).toBe("Rückgabe bis Mittwoch, 30. Dezember, geschätzt");
    expect(rows.map((r) => r.end)).toContain(null);
    // They stand in the list and in the scene, so they are not said a second time.
    expect(waitingWithoutParcel({ rest: [] }, rows)).toEqual([]);
  });
  it("shows a return without its order", () => {
    const record = {
      id: "r",
      status: "initiated" as const,
      declaredOn: null,
      shippedOn: null,
      askedOn: null,
      items: [{ name: "Hemd", quantity: 1 }],
      refund: { status: "pending", expectedMinor: 100, receivedMinor: 0 },
      order: { id: "gone", currency: "EUR", retailer: "Shop" },
    };
    expect(returnRows([record], [], { today, locale: "de-DE", t: translator("de") })[0]).toMatchObject({
      end: null,
      label: "Noch nicht verschickt",
    });
  });
});

describe("what can still go back", () => {
  it("is worth what was paid, without what already came back", () => {
    const o = order();
    expect(valueOfRest(o)).toBe(6490);
    const refunds = [{ returnId: "x", status: "received" as const, expectedMinor: 1500, receivedMinor: 1495 }];
    expect(valueOfRest({ ...o, refunds })).toBe(4995);
  });
  it("comes before money that is not late yet", () => {
    const o = { ...order({ delivered: -27, returned: { status: "shipped", shippedOn: day(-2) } }), openPieces: 1 };
    expect(nextEvent(o, today)?.kind).toBe("window");
  });
});

describe("the lifeline", () => {
  const context = { today, locale: "de-DE", t: translator("de") };
  const current = (o: TestOrder) => buildLifeline(o, context).find((s) => s.state === "now")!;
  it("never shows how far a parcel is without a date", () => {
    const stage = current(order({ status: "shipped" }));
    expect(stage).toMatchObject({ key: "delivered", end: null });
    expect(stage.line).toBeUndefined();
  });
  it("counts the days between two known dates", () => {
    expect(current(order({ returnDeadline: day(5) }))).toMatchObject({
      key: "return",
      left: "noch 5 Tage",
      line: { today: 50, point: 100 },
    });
  });
  it("shows late money behind its expected day", () => {
    const stage = current(lateMoney());
    expect(stage).toMatchObject({ key: "refund", tone: "danger", estimated: true, left: "seit 3 Tagen erwartet" });
    expect(stage.line).toMatchObject({ late: true, today: 100 });
  });
  it("gives the word in the list the colour of its line", () => {
    const late = lateMoney();
    expect(orderHeadline(late, context).tone).toBe("danger");
    expect(nextEvent(late, today)?.tone).toBe("danger");
    // Someone who asked the shop a moment ago has done their part.
    const asked = { ...late, returns: late.returns.map((r) => ({ ...r, askedOn: today })) };
    expect([orderHeadline(asked, context).tone, nextEvent(asked, today)?.tone, current(asked).tone]).toEqual([
      "warning",
      "warning",
      "warning",
    ]);
  });
  it("gives a year to a date in another year", () => {
    expect(orderHeadline(order({ returnDeadline: "2027-12-22" }), context).text).toBe("Rückgabe bis 22. Dez. 2027");
    expect(formatNear("2027-01-01", "de-DE", today)).toBe("Fr, 1. Jan. 2027");
  });
  it("draws a term that ends today up to its end", () =>
    expect(drawWhole({ start: day(-4), end: today }, today)).toMatchObject({ today: 100, point: 100, rest: null }));
});
