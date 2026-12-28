import type { Account } from "@/features/account/context";
import type { Order } from "@/features/orders/queries";
import type { WayStop } from "@/features/way/components/hero";
import type { PlainMessage } from "@/i18n/translate";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import { formatDay, formatWeekday } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { shareLeft, type Period } from "./hourglass";
import { nextReturnStep, type ReturnStatus, type ReturnWindow } from "./lifecycle";
import type { ReturnRecord } from "./queries";
import { moneyState, REFUND_CHECK_DAYS } from "./refund";

export type ReturnSituation =
  "declare" | "send" | "waiting" | "asked" | "late" | "short" | "refunded" | "rejected" | "closed";
type Context = Pick<Account, "t" | "locale" | "today">;

/** What the hourglass and the words beside it show. */
type Glass = { left: number | null; above: string | null; below: string | null };
export type Reading = {
  situation: ReturnSituation | "window";
  title: string;
  reason: string;
  /** What kind of date stands in the title. Null when there is no date to act on. */
  kind: DateKind | null;
  estimated: boolean;
  /** The day something has to happen, or is expected to. */
  until: IsoDate | null;
  /** What to do next, in a few words. */
  next: string;
  glass: Glass;
  stops: WayStop[];
  part?: number;
  /** Lower comes first. The same order as on the overview: send, a period that ends soon, money, the rest. */
  rank: number;
};

export type DateKind = "withdrawal" | "retailer" | "user" | "estimate" | "unknown";
/** Four kinds of dates that must not be mixed up, and what each one means. */
export const DATE_KINDS: Record<DateKind, { name: PlainMessage; meaning: PlainMessage }> = {
  withdrawal: {
    name: "Right of withdrawal by law",
    meaning:
      "For most online purchases in the EU you can withdraw within 14 days of delivery. Some products are excluded.",
  },
  retailer: {
    name: "Voluntary return of the shop",
    meaning: "Many shops allow longer than the law. Their own terms decide what applies, also for sale items.",
  },
  user: { name: "Your own entry", meaning: "You took this date from the shop, a mail or a document and saved it." },
  estimate: {
    name: "Our estimate",
    meaning: "We count 14 days from the day you sent it. The shop has not promised this date.",
  },
  unknown: { name: "Not known", meaning: "Nothing is saved from which a date could be worked out." },
};

/** The terms of a shop change. After this many days we say that ours have not been checked lately. */
const TERMS_CHECK_DAYS = 90;
export const termsAreFresh = (checkedOn: IsoDate | null, today: IsoDate) =>
  checkedOn !== null && daysBetween(checkedOn, today) <= TERMS_CHECK_DAYS;

/** An inquiry is not a refund: what is known about the money, apart from where the parcel is. */
export function refundWords(record: Pick<ReturnRecord, "status" | "refund">, { t, locale, today }: Context): string {
  const { status, refund } = record;
  if (status === "refunded")
    return refund?.receivedOn
      ? t("Arrived on {date}", { date: formatDay(refund.receivedOn, locale, today) })
      : t("Arrived");
  if (status === "rejected") return t("Rejected by the shop");
  if (status === "closed") return t("Nothing expected");
  if (refund && refund.receivedMinor > 0) return t("A part has arrived");
  if (status === "refund_pending") return t("Announced by the shop, not arrived yet");
  if (status === "initiated") return t("Nothing sent yet, so no money is due");
  return t("Expected, not confirmed by the shop");
}

const between = (from: IsoDate | null, to: IsoDate | null) => (from && to && from <= to ? { from, to } : null);

/** The sand for a period that is running, with its days in words. */
function running(period: Period | null, { t, today }: Context): Glass {
  if (!period) return { left: null, above: null, below: null };
  const days = daysBetween(today, period.to);
  const gone = daysBetween(period.from, today);
  return {
    left: shareLeft(period, today),
    above: days < 0 ? null : days === 0 ? t("Only today") : t.count(days, "1 day left", "{n} days left"),
    below: gone > 0 ? t.count(gone, "1 day gone", "{n} days gone") : null,
  };
}
const over = (below: string | null = null): Glass => ({ left: 0, above: null, below });

/** A purchase that can still go back. */
export function readWindow(
  order: Pick<Order, "deliveredOn" | "orderedOn" | "openPieces" | "items" | "returnWindow">,
  context: Context,
): Reading {
  const { t, locale, today } = context;
  const w = order.returnWindow;
  const rest = order.items.reduce((sum, i) => sum + i.quantity, 0) > order.openPieces;
  const until = w.deadline!;
  const from = order.deliveredOn ?? order.orderedOn;
  const date = formatWeekday(until, locale, today);
  const glass = running(between(from, until), context);
  return {
    situation: "window",
    title:
      until === today
        ? rest
          ? t("You can return the rest until today.")
          : t("You can return this until today.")
        : rest
          ? t("You can return the rest until {date}.", { date })
          : t("You can return this until {date}.", { date }),
    reason: w.explanation,
    kind: w.basis,
    estimated: w.estimated,
    until,
    next: t("Decide whether it stays or goes back"),
    glass,
    stops: [
      {
        name: order.deliveredOn ? t("Arrived") : t("Ordered"),
        note: formatDay(from, locale, today),
        reached: true,
      },
      { name: t("Last day to return||station"), note: formatDay(until, locale, today), reached: false },
    ],
    part: 1 - (glass.left ?? 1),
    rank: w.state === "due_soon" ? 1 : 4,
  };
}

type OrderFacts = {
  deliveredOn: IsoDate | null;
  withdrawalUntil: IsoDate | null;
  returnWindow: Pick<ReturnWindow, "deadline" | "basis" | "estimated">;
};
/** A return: where it stands, until when something has to happen, and why. */
export function readReturn(record: ReturnRecord, order: OrderFacts, context: Context): Reading {
  const { t, locale, today } = context;
  const day = (d: IsoDate) => formatDay(d, locale, today);
  const money = (minor: number) => formatMoney(minor, record.order.currency, locale);
  const refund = record.refund ?? { expectedMinor: 0, receivedMinor: 0, receivedOn: null };
  const missing = refund.expectedMinor - refund.receivedMinor;
  const isOver = record.status === "closed" || record.status === "rejected";
  const stops = stopsOf(record, order, context);
  const base = { kind: null, estimated: false, until: null, stops, rank: 5 } as const;

  if (record.status === "initiated") {
    const step = nextReturnStep(record, order.returnWindow, order.withdrawalUntil, today);
    if (step.step === "declare")
      return {
        ...base,
        situation: "declare",
        title: t("Tell the shop by {date} that you are withdrawing.", { date: formatWeekday(step.by, locale, today) }),
        reason: t(
          "The date is estimated. Just sending it back is not enough. After that you have 14 days to post the parcel.",
        ),
        kind: "withdrawal",
        estimated: step.estimated,
        until: step.by,
        next: t("Tell the shop that you are withdrawing"),
        glass: running(between(order.deliveredOn, step.by), context),
        rank: 0,
      };
    if (step.step === "late")
      return {
        ...base,
        situation: "send",
        title: t("The return has not been sent."),
        reason: t("The return window ended on {date}. Ask the shop whether it still accepts the return.", {
          date: `${day(step.ended)}${step.estimated ? ` ${t("(estimated)")}` : ""}`,
        }),
        kind: order.returnWindow.basis,
        estimated: step.estimated,
        until: step.ended,
        next: t("Ask the shop whether it still accepts the return"),
        glass: over(t.count(daysBetween(step.ended, today), "1 day too late", "{n} days too late")),
        rank: 0,
      };
    // After a withdrawal the law gives 14 days to post the parcel. A shop that allows longer keeps its own date.
    const byLaw = step.declared && step.by !== order.returnWindow.deadline;
    return {
      ...base,
      situation: "send",
      title: step.by
        ? t("Send it back by {date}.", { date: formatWeekday(step.by, locale, today) })
        : t("The return has not been sent."),
      reason: step.declared
        ? t("You told the shop on {date}. From then on you have 14 days to post the parcel.", {
            date: day(record.declaredOn!),
          })
        : `${step.estimated && step.by ? `${t("The date is estimated.")} ` : ""}${t("Register the return with the shop first.")}`,
      kind: byLaw ? "withdrawal" : step.by ? order.returnWindow.basis : "unknown",
      estimated: step.estimated,
      until: step.by,
      next: t("Post the parcel and keep the receipt"),
      glass:
        step.by && step.by < today
          ? over(t.count(daysBetween(step.by, today), "1 day too late", "{n} days too late"))
          : running(between(step.declared ? record.declaredOn : order.deliveredOn, step.by), context),
      rank: 0,
    };
  }

  const inTime =
    record.declaredOn !== null && order.withdrawalUntil !== null && record.declaredOn <= order.withdrawalUntil;
  const lawOfRefunds = inTime
    ? t(
        "After you withdraw, the shop usually has to refund within 14 days but may wait for the goods or proof of sending.",
      )
    : "";
  const sentAgo = record.shippedOn ? daysBetween(record.shippedOn, today) : null;
  const expected = record.shippedOn && addDays(record.shippedOn, REFUND_CHECK_DAYS);

  switch (moneyState(record, today)) {
    case "short":
      return {
        ...base,
        situation: "short",
        title: t("{amount} still missing.", { amount: money(missing) }),
        reason: refund.receivedOn
          ? t("{received} of {expected} arrived on {date}.", {
              received: money(refund.receivedMinor),
              expected: money(refund.expectedMinor),
              date: day(refund.receivedOn),
            })
          : "",
        next: t("Ask the shop for the rest"),
        glass: over(),
        rank: 2,
      };
    case "asked": {
      const until = addDays(record.askedOn!, REFUND_CHECK_DAYS);
      return {
        ...base,
        situation: "asked",
        title: t("{amount} still missing.", { amount: money(missing) }),
        reason: t("You asked the shop on {date}. If nothing arrives by {next}, we remind you on your overview.", {
          date: day(record.askedOn!),
          next: day(addDays(until, 1)),
        }),
        kind: "estimate",
        estimated: true,
        until,
        next: t("Wait for the shop's answer until {date}", { date: day(until) }),
        glass: running({ from: record.askedOn!, to: until }, context),
        rank: 3,
      };
    }
    case "late":
      return {
        ...base,
        situation: "late",
        title: t("{amount} still missing.", { amount: money(missing) }),
        reason: [
          record.askedOn
            ? t("You asked the shop on {date}. A second message with a date can help.", { date: day(record.askedOn) })
            : t.count(sentAgo ?? 0, "Sent back 1 day ago.", "Sent back {n} days ago."),
          lawOfRefunds || t("It is reasonable to ask the shop now."),
        ].join(" "),
        kind: expected ? "estimate" : null,
        estimated: expected !== null,
        until: expected,
        next: t("Ask the shop where the money is"),
        glass: over(
          expected && expected < today
            ? t.count(daysBetween(expected, today), "1 day longer than usual", "{n} days longer than usual")
            : null,
        ),
        rank: 2,
      };
    case "waiting":
      return {
        ...base,
        situation: "waiting",
        title: t("{amount} still to come back.", { amount: money(missing) }),
        reason: [
          record.shippedOn &&
            t("Sent back on {date}. If nothing arrives by {next}, we remind you on your overview.", {
              date: day(record.shippedOn),
              next: day(addDays(record.shippedOn, REFUND_CHECK_DAYS + 1)),
            }),
          lawOfRefunds,
        ]
          .filter(Boolean)
          .join(" "),
        kind: expected ? "estimate" : "unknown",
        estimated: expected !== null,
        until: expected,
        next: expected
          ? t("Wait for the money until {date}, then ask", { date: day(expected) })
          : t("Wait for the money"),
        glass: running(between(record.shippedOn, expected), context),
        rank: 3,
      };
  }

  if (record.status === "refunded") {
    const took = record.shippedOn && refund.receivedOn ? daysBetween(record.shippedOn, refund.receivedOn) : 0;
    return {
      ...base,
      situation: "refunded",
      title: refund.receivedOn
        ? t("{amount} arrived on {date}.", { amount: money(refund.receivedMinor), date: day(refund.receivedOn) })
        : t("{amount} arrived.", { amount: money(refund.receivedMinor) }),
      reason:
        missing > 0 ? t("That is {amount} less than expected.", { amount: money(missing) }) : t("This return is done."),
      next: t("Nothing to do"),
      glass: over(took > 0 ? t.count(took, "The money took 1 day", "The money took {n} days") : null),
    };
  }
  return isOver && record.status === "rejected"
    ? {
        ...base,
        situation: "rejected",
        title: t("The shop rejected this return."),
        reason: t(
          "The shop did not accept this return. A consumer advice centre (Verbraucherzentrale in Germany) can tell you whether that is justified.",
        ),
        next: t("Ask the shop for the reason"),
        glass: over(),
      }
    : {
        ...base,
        situation: "closed",
        title: t("This return is closed."),
        reason:
          refund.receivedMinor > 0
            ? t("{amount} arrived.", { amount: money(refund.receivedMinor) })
            : t("Closed without a recorded refund."),
        next: t("Nothing to do"),
        glass: over(),
      };
}

/** The stations of a return with the days that are saved. Nothing is filled in that nobody entered. */
function stopsOf(record: ReturnRecord, order: OrderFacts, { t, locale, today }: Context): WayStop[] {
  const day = (d: IsoDate) => formatDay(d, locale, today);
  const received: ReturnStatus[] = ["received", "refund_pending", "refunded"];
  const isOver = record.status === "closed" || record.status === "rejected";
  const byLaw = record.status === "initiated" && order.returnWindow.basis === "withdrawal" && order.withdrawalUntil;
  const open = t("Open||not finished");
  // Entered afterwards, the day of the entry would stand after the day it was sent.
  const entered = record.createdAt.slice(0, 10);
  const started = !record.shippedOn || entered <= record.shippedOn ? day(entered) : null;
  const arrived = record.receivedOn !== null || received.includes(record.status);
  return [
    record.declaredOn || byLaw
      ? {
          name: t("Told the shop||station"),
          note: record.declaredOn ? day(record.declaredOn) : open,
          reached: record.declaredOn !== null,
        }
      : { name: t("Return started||station"), note: started, reached: true },
    {
      name: t("Sent back||station"),
      note: record.shippedOn ? day(record.shippedOn) : isOver ? t("Not sent") : open,
      reached: record.shippedOn !== null || arrived,
    },
    {
      name: t("Received by shop||station"),
      note: record.receivedOn ? day(record.receivedOn) : t("Not entered"),
      reached: arrived && record.receivedOn !== null,
    },
    {
      name: t("Money arrived||station"),
      note:
        record.status === "refunded"
          ? record.refund?.receivedOn && day(record.refund.receivedOn)
          : isOver
            ? t("Nothing expected")
            : open,
      reached: record.status === "refunded",
    },
  ];
}
