import type { PlainMessage, Translate } from "@/i18n/translate";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";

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
  deliveredOn: IsoDate | null;
  returnDeadline: IsoDate | null;
  retailer: { name: string; windowDays: number | null; basis: string; own?: boolean; special?: SpecialPeriod[] };
};

type Deadline = { on: IsoDate; basis: ReturnBasis; explanation: string };

/** The deadline from the shop's normal period, or null while the days have not started. */
function regularDeadline(order: ReturnPolicyInput, windowDays: number, t: Translate): Deadline | null {
  const { basis, name, own } = order.retailer;
  const values = { shop: name, n: windowDays };
  if (basis === "order") {
    return {
      on: addDays(order.orderedOn, windowDays),
      basis: "retailer",
      explanation: own
        ? t("Counted with the rule you saved: {shop} allows {n} days from the order date.", values)
        : t("Estimated: {shop} usually allows {n} days from the order date.", values),
    };
  }
  if (!order.deliveredOn) return null;
  if (basis === "dispatch") {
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
  return special.flatMap((period) => {
    const date = period.countedOn === "order" ? order.orderedOn : order.deliveredOn;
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
    const start = basis === "delivery" ? order.deliveredOn : order.orderedOn;
    if (!start || period.days === null) return [];
    const values = { ...range, n: period.days };
    const explanation =
      period.countedOn === "order"
        ? t("Estimated: {shop} allows {n} days for orders from {from} to {to}.", values)
        : t("Estimated: {shop} allows {n} days for deliveries from {from} to {to}.", values);
    return [{ on: addDays(start, period.days), basis: "retailer" as const, explanation }];
  });
}

export function getReturnWindow(
  order: ReturnPolicyInput,
  context: { today: IsoDate; country: string; reminderDays: number; t: Translate },
): ReturnWindow {
  const { t } = context;
  const none: ReturnWindow = {
    state: "none",
    deadline: null,
    daysLeft: null,
    basis: "unknown",
    estimated: false,
    explanation: t("This order was cancelled."),
  };
  if (order.status === "cancelled") return none;

  const resolve = (deadline: IsoDate, basis: ReturnBasis, explanation: string): ReturnWindow => {
    const daysLeft = daysBetween(context.today, deadline);
    const state = daysLeft < 0 ? "passed" : daysLeft <= context.reminderDays ? "due_soon" : "open";
    return { state, deadline, daysLeft, basis, estimated: basis !== "user", explanation };
  };

  if (order.returnDeadline) return resolve(order.returnDeadline, "user", t("You entered this date from the shop."));

  const { windowDays, name, own } = order.retailer;
  const withdrawalApplies = WITHDRAWAL_COUNTRIES.has(context.country);
  if (windowDays !== null) {
    const regular = regularDeadline(order, windowDays, t);
    if (!regular) {
      return {
        state: "waiting",
        deadline: null,
        daysLeft: null,
        basis: "retailer",
        estimated: true,
        explanation: `${t("Starts once the order is delivered.")} ${own ? t("{shop} allows {n} days, as you saved.", { shop: name, n: windowDays }) : t("{shop} usually allows {n} days.", { shop: name, n: windowDays })}`,
      };
    }
    const deadlines = [regular, ...specialDeadlines(order, t)];
    // A period from the order date can be over soon after a late delivery, while the withdrawal period still runs.
    if (!own && withdrawalApplies && order.deliveredOn) {
      deadlines.push({
        on: addDays(order.deliveredOn, WITHDRAWAL_DAYS),
        basis: "withdrawal",
        explanation: t(
          "Estimated from the general 14-day EU withdrawal period, which ends later here than the {n} days of {shop}. Some products are excluded.",
          { shop: name, n: windowDays },
        ),
      });
    }
    const latest = deadlines.reduce((a, b) => (b.on > a.on ? b : a));
    return resolve(latest.on, latest.basis, `${latest.explanation} ${t("Check the shop's policy for this item.")}`);
  }

  if (withdrawalApplies) {
    if (!order.deliveredOn) {
      return {
        state: "waiting",
        deadline: null,
        daysLeft: null,
        basis: "withdrawal",
        estimated: true,
        explanation: `${t("Starts once the order is delivered.")} ${t("Online purchases in the EU usually have a 14-day withdrawal period.")}`,
      };
    }
    return resolve(
      addDays(order.deliveredOn, WITHDRAWAL_DAYS),
      "withdrawal",
      t(
        "Estimated from the general 14-day EU withdrawal period for online purchases. Some products are excluded, and {shop} may allow longer.",
        { shop: name },
      ),
    );
  }
  return {
    state: "unknown",
    deadline: null,
    daysLeft: null,
    basis: "unknown",
    estimated: true,
    explanation: t("We don't know the return period of {shop}. Add the shop's date and it shows up on your overview.", {
      shop: name,
    }),
  };
}
