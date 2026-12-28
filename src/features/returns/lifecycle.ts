import type { PlainMessage, Translate } from "@/i18n/translate";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { lastWorkingDay } from "./calendar";

export const RETURN_STATUSES = [
  "initiated",
  "shipped",
  "received",
  "refund_pending",
  "refunded",
  "rejected",
  "closed",
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

/** Mirrors public.return_transition_allowed in the database. tests/integration keeps both equal. */
export const RETURN_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> = {
  initiated: ["shipped", "closed"],
  shipped: ["received", "refund_pending", "refunded", "rejected", "closed"],
  received: ["refund_pending", "refunded", "rejected", "closed"],
  refund_pending: ["refunded", "rejected", "closed"],
  rejected: ["refund_pending", "closed"],
  refunded: ["refund_pending", "closed"],
  closed: [],
};

export const RETURN_LABELS: Record<ReturnStatus, PlainMessage> = {
  initiated: "Not sent yet",
  shipped: "Sent back",
  received: "Received by shop",
  refund_pending: "Waiting for refund",
  refunded: "Refunded",
  rejected: "Rejected",
  closed: "Closed",
};

/** The place on the page of a return where the message to the shop opens. */
export const LETTER_PLACE = "letter";

export const OPEN_RETURN_STATUSES: readonly ReturnStatus[] = ["initiated", "shipped", "received", "refund_pending"];

/** What the button for a transition says. */
export const TRANSITION_ACTIONS: Record<Exclude<ReturnStatus, "initiated">, PlainMessage> = {
  shipped: "I sent it back",
  received: "Shop received it",
  refund_pending: "Refund announced",
  refunded: "Money arrived",
  rejected: "Shop rejected it",
  closed: "Close without refund",
};

// ---------------------------------------------------------------- deadlines

/** Countries where the 14-day withdrawal right from the EU Consumer Rights Directive applies (EU and EEA). */
const WITHDRAWAL_COUNTRIES = new Set(
  "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO".split(" "),
);
const WITHDRAWAL_DAYS = 14;
/** After the withdrawal is declared, the goods have to be posted within 14 days (section 357 BGB). */
export const POSTING_DAYS = 14;

/** Who sells there. There is no right of withdrawal against a private person. */
export type Sellers = "shop" | "mixed" | "private";
type Seller = { retailer: { sellers?: Sellers }; boughtFromBusiness?: boolean | null };
/** True when a business sold it: every normal shop, on a marketplace only when the person said so. */
export const soldByBusiness = (order: Seller) =>
  (order.retailer.sellers ?? "shop") === "shop" || order.boughtFromBusiness === true;

/** The last day to declare a withdrawal, or null when the right does not apply or the days have not started. */
export function withdrawalEnd(
  order: Seller & { status: string; deliveredOn: IsoDate | null },
  country: string,
): IsoDate | null {
  if (order.status === "cancelled" || !order.deliveredOn) return null;
  if (!WITHDRAWAL_COUNTRIES.has(country) || !soldByBusiness(order)) return null;
  return lastWorkingDay(addDays(order.deliveredOn, WITHDRAWAL_DAYS), country);
}

export type ReturnBasis = "user" | "retailer" | "withdrawal" | "unknown";
export type ReturnWindow = {
  /** none: nothing to return. waiting: the clock starts on delivery. unknown: not enough information. */
  state: "none" | "waiting" | "unknown" | "open" | "due_soon" | "passed";
  deadline: IsoDate | null;
  daysLeft: number | null;
  basis: ReturnBasis;
  /** True unless the user read the date off the retailer. The UI must say "estimated". */
  estimated: boolean;
  explanation: string;
  /** Set where private people sell as well: the answer decides whether there is a period at all. */
  askSeller?: true;
};

/** A longer period that a shop announced for a limited time. Exactly one of until and days is set. */
export type SpecialPeriod = {
  countedOn: "order" | "delivery";
  from: IsoDate;
  to: IsoDate;
  until: IsoDate | null;
  days: number | null;
};

export type ReturnPolicyInput = {
  status: string;
  orderedOn: IsoDate;
  /** False when orderedOn is only the delivery date standing in for a day the person did not know. */
  orderedOnKnown?: boolean;
  deliveredOn: IsoDate | null;
  returnDeadline: IsoDate | null;
  boughtFromBusiness?: boolean | null;
  retailer: {
    name: string;
    windowDays: number | null;
    basis: string;
    own?: boolean;
    special?: SpecialPeriod[];
    sellers?: Sellers;
  };
};

type Deadline = { on: IsoDate; basis: ReturnBasis; explanation: string };

/** The deadline from the shop's normal period, or null while its first day is not known. */
function regularDeadline(order: ReturnPolicyInput, windowDays: number, t: Translate): Deadline | null {
  const { basis, name, own } = order.retailer;
  const values = { shop: name, n: windowDays };
  if (basis === "order" || basis === "dispatch") {
    // Counting from a stand-in date would show a day that is too late.
    if (order.orderedOnKnown === false) return null;
    if (basis === "order")
      return {
        on: addDays(order.orderedOn, windowDays),
        basis: "retailer",
        explanation: own
          ? t("Counted with the rule you saved: {shop} allows {n} days from the order date.", values)
          : t("Estimated: {shop} usually allows {n} days from the order date.", values),
      };
    if (!order.deliveredOn) return null;
    // We do not know the day of dispatch, so counting from the order date is the cautious choice.
    const rule = own
      ? t("Counted with the rule you saved: {shop} allows {n} days from dispatch.", values)
      : t("Estimated: {shop} usually allows {n} days from dispatch.", values);
    return {
      on: addDays(order.orderedOn, windowDays),
      basis: "retailer",
      explanation: `${rule} ${t("To be safe, the days are counted from the order date.")}`,
    };
  }
  if (!order.deliveredOn) return null;
  return {
    on: addDays(order.deliveredOn, windowDays),
    basis: "retailer",
    explanation: own
      ? t("Counted with the rule you saved: {shop} allows {n} days from delivery.", values)
      : t("Estimated: {shop} usually allows {n} days from delivery.", values),
  };
}

function specialDeadlines(order: ReturnPolicyInput, t: Translate): Deadline[] {
  const { name: shop, basis, special = [] } = order.retailer;
  const orderedOn = order.orderedOnKnown === false ? null : order.orderedOn;
  return special.flatMap((period) => {
    const date = period.countedOn === "order" ? orderedOn : order.deliveredOn;
    if (!date || date < period.from || date > period.to) return [];
    const range = { shop, from: formatDate(period.from, t.language), to: formatDate(period.to, t.language) };
    if (period.until) {
      const values = { ...range, until: formatDate(period.until, t.language) };
      const explanation =
        period.countedOn === "order"
          ? t("Estimated: {shop} extended returns to {until} for orders from {from} to {to}.", values)
          : t("Estimated: {shop} extended returns to {until} for deliveries from {from} to {to}.", values);
      return [{ on: period.until, basis: "retailer" as const, explanation }];
    }
    const start = basis === "delivery" ? order.deliveredOn : orderedOn;
    if (!start || period.days === null) return [];
    const values = { ...range, n: period.days };
    const explanation =
      period.countedOn === "order"
        ? t("Estimated: {shop} allows {n} days for orders from {from} to {to}.", values)
        : t("Estimated: {shop} allows {n} days for deliveries from {from} to {to}.", values);
    return [{ on: addDays(start, period.days), basis: "retailer" as const, explanation }];
  });
}

type WindowContext = { today: IsoDate; country: string; reminderDays: number; t: Translate };

export function getReturnWindow(order: ReturnPolicyInput, context: WindowContext): ReturnWindow {
  const { t, country } = context;
  const { windowDays, name, own, basis } = order.retailer;
  const without = (
    state: ReturnWindow["state"],
    from: ReturnBasis,
    explanation: string,
    extra: Partial<ReturnWindow> = {},
  ): ReturnWindow => ({
    state,
    deadline: null,
    daysLeft: null,
    basis: from,
    estimated: state !== "none",
    explanation,
    ...extra,
  });
  const resolve = ({ on, basis: from, explanation }: Deadline): ReturnWindow => {
    const daysLeft = daysBetween(context.today, on);
    const state = daysLeft < 0 ? "passed" : daysLeft <= context.reminderDays ? "due_soon" : "open";
    return { state, deadline: on, daysLeft, basis: from, estimated: from !== "user", explanation };
  };

  if (order.status === "cancelled") return without("none", "unknown", t("This order was cancelled."));
  if (order.returnDeadline)
    return resolve({ on: order.returnDeadline, basis: "user", explanation: t("You entered this date from the shop.") });

  const business = soldByBusiness(order);
  if (!business && windowDays === null)
    return order.boughtFromBusiness === false
      ? without(
          "unknown",
          "unknown",
          t(
            "There is no right of withdrawal with private sellers. Check quickly whether {shop} protects your purchase.",
            { shop: name },
          ),
        )
      : without(
          "unknown",
          "unknown",
          t("There is no right of withdrawal with private sellers. Did you buy from a business?"),
          { askSeller: true },
        );

  const withdrawalApplies = business && WITHDRAWAL_COUNTRIES.has(country);
  const starts = t("Starts once the order is delivered.");
  if (withdrawalApplies && !order.deliveredOn) {
    if (windowDays === null)
      return without(
        "waiting",
        "withdrawal",
        `${starts} ${t("Online purchases in the EU usually have a 14-day withdrawal period.")}`,
      );
    if (basis === "order")
      return without(
        "waiting",
        "retailer",
        t(
          "Starts at the latest when everything has arrived. {shop} counts {n} days from the order, but you usually have at least 14 days from delivery.",
          { shop: name, n: windowDays },
        ),
      );
  }

  const legal = withdrawalEnd(order, country);
  const moved = legal !== null && legal !== addDays(order.deliveredOn!, WITHDRAWAL_DAYS);
  const dayRule = moved ? ` ${t("Day 14 is a weekend or public holiday, so the next working day counts.")}` : "";

  if (windowDays !== null) {
    const regular = regularDeadline(order, windowDays, t);
    const deadlines = [...(regular ? [regular] : []), ...(order.deliveredOn ? specialDeadlines(order, t) : [])];
    // A shop's own terms cannot take away the 14 days, whoever entered them.
    if (legal)
      deadlines.push({
        on: legal,
        basis: "withdrawal",
        explanation:
          regular !== null
            ? t(
                "Estimated from the general 14-day EU withdrawal period, which ends later here than the {n} days of {shop}. Some products are excluded.",
                { shop: name, n: windowDays },
              ) + dayRule
            : t(
                "Estimated from the general 14-day EU withdrawal period. {shop} counts {n} days from the order, but the order date is not saved. Some products are excluded.",
                { shop: name, n: windowDays },
              ) + dayRule,
      });
    if (!regular && deadlines.length === 0) {
      const allows = own
        ? t("{shop} allows {n} days, as you saved.", { shop: name, n: windowDays })
        : t("{shop} usually allows {n} days.", { shop: name, n: windowDays });
      return order.deliveredOn
        ? without(
            "unknown",
            "unknown",
            t("{shop} counts {n} days from the order. Add the order date to see the deadline.", {
              shop: name,
              n: windowDays,
            }),
          )
        : without("waiting", "retailer", `${starts} ${allows}`);
    }
    const latest = deadlines.reduce((a, b) => (b.on > a.on ? b : a));
    return resolve({ ...latest, explanation: `${latest.explanation} ${t("Check the shop's policy for this item.")}` });
  }

  if (legal)
    return resolve({
      on: legal,
      basis: "withdrawal",
      explanation:
        t(
          "Estimated from the general 14-day EU withdrawal period for online purchases. Some products are excluded, and {shop} may allow longer.",
          { shop: name },
        ) + dayRule,
    });
  return without(
    "unknown",
    "unknown",
    t("We don't know the return period of {shop}. Add the shop's date and it shows up on your overview.", {
      shop: name,
    }),
  );
}

// ---------------------------------------------------------------- the next step of a return

export type ReturnStep =
  | { step: "declare"; by: IsoDate; estimated: boolean }
  | { step: "send"; by: IsoDate | null; estimated: boolean; declared: boolean }
  /** The period ended before anything was declared or sent. */
  | { step: "late"; ended: IsoDate; estimated: boolean };

/** What a return that has not been posted needs next. Sending goods back is not a withdrawal, saying so is. */
export function nextReturnStep(
  record: { declaredOn: IsoDate | null },
  window: Pick<ReturnWindow, "deadline" | "basis" | "estimated">,
  withdrawalUntil: IsoDate | null,
  today: IsoDate,
): ReturnStep {
  const { deadline, estimated } = window;
  if (record.declaredOn) {
    const posting = addDays(record.declaredOn, POSTING_DAYS);
    const longer = deadline !== null && deadline > posting;
    return { step: "send", by: longer ? deadline : posting, estimated: longer ? estimated : true, declared: true };
  }
  if (window.basis === "withdrawal" && withdrawalUntil && withdrawalUntil >= today)
    return { step: "declare", by: withdrawalUntil, estimated };
  if (deadline && deadline < today) return { step: "late", ended: deadline, estimated };
  return { step: "send", by: deadline, estimated, declared: false };
}
