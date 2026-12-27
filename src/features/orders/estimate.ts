import type { IsoDate } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { getReturnWindow, type ReturnPolicyInput } from "@/features/returns/lifecycle";

export type Shop = ReturnPolicyInput["retailer"] & { id: string; sellers: "shop" | "mixed" | "private" };
type Context = Parameters<typeof getReturnWindow>[1] & { locale: string };

export const findShop = (shops: Shop[], name: string) => {
  const wanted = name.trim().toLowerCase();
  // A person's own version of a shop wins over the shared one, like in save_order.
  return wanted
    ? ([...shops].sort((a, b) => Number(b.own) - Number(a.own)).find((s) => s.name.toLowerCase() === wanted) ?? null)
    : null;
};

/** Shops that count from the order or the dispatch need the order date. Everyone else does not. */
export const countsFromOrder = (shop: Shop | null) =>
  shop !== null &&
  ((shop.windowDays !== null && shop.basis !== "delivery") ||
    Boolean(shop.special?.some((p) => p.countedOn === "order")));

/**
 * Without the order date, everything the shop counts from it is left out. The delivery date stands in for it in the
 * database and would promise more days than there are.
 */
export function withoutOrderDate(input: ReturnPolicyInput): ReturnPolicyInput {
  const { retailer } = input;
  return {
    ...input,
    retailer: {
      ...retailer,
      windowDays: retailer.basis === "delivery" ? retailer.windowDays : null,
      special: retailer.special?.filter((p) => p.countedOn === "delivery" && retailer.basis === "delivery"),
    },
  };
}

export type Preview = { text: string; reason?: string; tone: "muted" | "accent" | "warning"; deadline?: IsoDate };

/** The line above the save button: what the entries so far mean for sending something back. */
export function previewReturn(
  order: {
    shop: Shop | null;
    shopName: string;
    status: string;
    orderedOn: IsoDate | null;
    deliveredOn: IsoDate | null;
    returnDeadline: IsoDate | null;
    fromBusiness: boolean | null;
  },
  context: Context,
): Preview | null {
  const { t, locale } = context;
  if (order.status === "cancelled") return null;
  if (!order.returnDeadline && order.shop) {
    if (order.shop.sellers === "private" || (order.shop.sellers === "mixed" && order.fromBusiness === false))
      return {
        text: t("No return date is estimated."),
        reason: t("There is no right of withdrawal with private sellers. What counts is what you agreed with them."),
        tone: "muted",
      };
    if (order.shop.sellers === "mixed" && order.fromBusiness === null)
      return { text: t("Whether you can return it depends on who sold it."), tone: "muted" };
  }
  const day = order.orderedOn ?? order.deliveredOn;
  if (!day || (!order.shopName.trim() && !order.returnDeadline)) return null;
  const input = {
    status: order.status,
    orderedOn: day,
    orderedOnKnown: order.orderedOn !== null,
    boughtFromBusiness: order.fromBusiness,
    deliveredOn: order.deliveredOn,
    returnDeadline: order.returnDeadline,
    retailer: order.shop ?? { name: order.shopName.trim(), windowDays: null, basis: "delivery" },
  };
  const missing = order.orderedOn === null && countsFromOrder(order.shop);
  const window = getReturnWindow(missing ? withoutOrderDate(input) : input, context);
  if (window.deadline === null) return { text: t("Return window"), reason: window.explanation, tone: "muted" };
  const date = formatDate(window.deadline, locale);
  const reason = missing
    ? t("Without the order date only the general 14 days are counted. {shop} counts from the order.", {
        shop: order.shop!.name,
      })
    : window.explanation;
  if (window.state === "passed")
    return {
      text: window.estimated
        ? t("The return window probably ended on {date}.", { date })
        : t("The return window ended on {date}.", { date }),
      reason,
      tone: "muted",
      deadline: window.deadline,
    };
  return {
    text: window.estimated ? t("Return by {date} (estimated)", { date }) : t("Return by {date}", { date }),
    reason,
    tone: window.state === "due_soon" ? "warning" : "accent",
    deadline: window.deadline,
  };
}
