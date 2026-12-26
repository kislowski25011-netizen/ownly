import type { PlainMessage, Translate } from "@/i18n/translate";
import { addDays } from "@/lib/dates";
import type { LifelineOrder } from "@/features/orders/lifeline";
import { getReturnWindow, type ReturnStatus } from "@/features/returns/lifecycle";

export type Path = "keep" | "return";
type Moment = {
  day: number;
  label: PlainMessage;
  note: PlainMessage;
  status: "ordered" | "shipped" | "delivered";
  returned?: ReturnStatus;
};

/** The same purchase told two ways. Every state below is computed by the code the app itself uses. */
export const MOMENTS: Record<Path, Moment[]> = {
  keep: [
    {
      day: 0,
      label: "Day 1",
      status: "ordered",
      note: "You add the order once. Price, shop and products are saved together.",
    },
    { day: 2, label: "Day 3", status: "shipped", note: "The tracking number sits with the order, not in an email." },
    {
      day: 4,
      label: "Day 5",
      status: "delivered",
      note: "It arrived. From now on the return window is counted for you.",
    },
    {
      day: 31,
      label: "Day 32",
      status: "delivered",
      note: "You get a warning before the window closes, while you can still decide.",
    },
    {
      day: 240,
      label: "Month 8",
      status: "delivered",
      note: "Something breaks. The invoice and the warranty are where you left them.",
    },
  ],
  return: [
    {
      day: 0,
      label: "Day 1",
      status: "ordered",
      note: "You add the order once. Price, shop and products are saved together.",
    },
    { day: 4, label: "Day 5", status: "delivered", note: "It does not fit. You start the return from the order." },
    {
      day: 6,
      label: "Day 7",
      status: "delivered",
      returned: "initiated",
      note: "The return waits on your list until you mark it as sent.",
    },
    {
      day: 8,
      label: "Day 9",
      status: "delivered",
      returned: "shipped",
      note: "The refund is now something OWNLY AI watches, so you don't have to.",
    },
    {
      day: 25,
      label: "Day 26",
      status: "delivered",
      returned: "shipped",
      note: "No money after two weeks. You get a message you can send to the shop.",
    },
    {
      day: 29,
      label: "Day 30",
      status: "delivered",
      returned: "refunded",
      note: "The money is in. Your spending for that month goes down by €89.90.",
    },
  ],
};

export const DEMO_START = "2027-03-01";
const DELIVERED = addDays(DEMO_START, 4);
export const DEMO_AMOUNT = 8990;

export function demoOrder(path: Path, index: number, t: Translate): { order: LifelineOrder; today: string } {
  const moment = MOMENTS[path][index];
  const today = addDays(DEMO_START, moment.day);
  const deliveredOn = moment.status === "delivered" ? DELIVERED : null;
  const returned = moment.returned;
  return {
    today,
    order: {
      status: moment.status,
      orderedOn: DEMO_START,
      deliveredOn,
      currency: "EUR",
      returnWindow: getReturnWindow(
        {
          status: moment.status,
          orderedOn: DEMO_START,
          deliveredOn,
          returnDeadline: null,
          retailer: { name: t("The shop"), windowDays: 30, basis: "delivery", checkedOn: null },
        },
        { today, country: "DE", reminderDays: 5, t },
      ),
      shipments:
        moment.status === "shipped"
          ? [
              {
                id: "s",
                carrier: "dhl",
                trackingNumber: null,
                status: "in_transit",
                statusSource: "user",
                estimatedOn: DELIVERED,
                syncedAt: null,
                events: [],
              },
            ]
          : [],
      returns: returned ? [{ id: "r", status: returned, createdAt: DEMO_START }] : [],
      refunds: returned
        ? [
            {
              id: "f",
              returnId: "r",
              status: returned === "refunded" ? "received" : "pending",
              expectedMinor: DEMO_AMOUNT,
              receivedMinor: returned === "refunded" ? DEMO_AMOUNT : 0,
              receivedOn: returned === "refunded" ? today : null,
            },
          ]
        : [],
      warranties:
        path === "keep" && moment.status === "delivered"
          ? [
              {
                id: "w",
                itemId: null,
                kind: "statutory",
                provider: null,
                startsOn: DELIVERED,
                endsOn: "2029-03-05",
                notes: null,
              },
            ]
          : [],
    },
  };
}
