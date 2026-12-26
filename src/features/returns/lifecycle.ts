import type { PlainMessage, Translate } from "@/i18n/translate";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";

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
  refunded: ["closed"],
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

export type ReturnPolicyInput = {
  status: string;
  orderedOn: IsoDate;
  deliveredOn: IsoDate | null;
  returnDeadline: IsoDate | null;
  retailer: { name: string; windowDays: number | null; basis: string; checkedOn: IsoDate | null; own?: boolean };
};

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

  const { windowDays, basis, name, own } = order.retailer;
  if (windowDays !== null) {
    const values = { shop: name, n: windowDays };
    const explain = (rule: string) => `${rule} ${t("Check the shop's policy for this item.")}`;
    if (basis === "order") {
      return resolve(
        addDays(order.orderedOn, windowDays),
        "retailer",
        explain(
          own
            ? t("Counted with the rule you saved: {shop} allows {n} days from the order date.", values)
            : t("Estimated: {shop} usually allows {n} days from the order date.", values),
        ),
      );
    }
    if (order.deliveredOn) {
      // When the policy counts from dispatch we do not know that date, so counting from the order date is the cautious choice.
      const dispatch = basis === "dispatch";
      return resolve(
        addDays(dispatch ? order.orderedOn : order.deliveredOn, windowDays),
        "retailer",
        explain(
          [
            own
              ? t(
                  dispatch
                    ? "Counted with the rule you saved: {shop} allows {n} days from dispatch."
                    : "Counted with the rule you saved: {shop} allows {n} days from delivery.",
                  values,
                )
              : t(
                  dispatch
                    ? "Estimated: {shop} usually allows {n} days from dispatch."
                    : "Estimated: {shop} usually allows {n} days from delivery.",
                  values,
                ),
            dispatch && t("To be safe, the days are counted from the order date."),
          ]
            .filter(Boolean)
            .join(" "),
        ),
      );
    }
    return {
      state: "waiting",
      deadline: null,
      daysLeft: null,
      basis: "retailer",
      estimated: true,
      explanation: `${t("Starts once the order is delivered.")} ${own ? t("{shop} allows {n} days, as you saved.", values) : t("{shop} usually allows {n} days.", values)}`,
    };
  }

  if (WITHDRAWAL_COUNTRIES.has(context.country)) {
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
    explanation: t("We have no return period for {shop}. Add the date from the shop to get reminders.", { shop: name }),
  };
}
