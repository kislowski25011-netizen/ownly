import type { Account } from "@/features/account/context";
import type { Order } from "@/features/orders/queries";
import { carrierName } from "@/features/tracking/carriers";
import type { Language } from "@/i18n/config";
import type { IsoDate } from "@/lib/dates";
import { quotesTheLaw, refundLetter, suggestedReplyBy, type LetterFacts, type LetterKind } from "./letters";
import { nextReturnStep } from "./lifecycle";
import type { ReturnRecord } from "./queries";
import { moneyState } from "./refund";

export type LetterDraft = { kind: LetterKind; facts: LetterFacts; language: Language; today: IsoDate };
type Person = Pick<Account, "country" | "name" | "today">;

const languageOf = ({ country }: Person): Language => (["DE", "AT", "CH"].includes(country) ? "de" : "en");
const base = (order: Order, person: Person) => ({
  currency: order.currency,
  orderNumber: order.orderNumber,
  orderedOn: order.orderedOnKnown ? order.orderedOn : null,
  deliveredOn: order.deliveredOn,
  replyBy: suggestedReplyBy(person.today, person.country),
  name: person.name,
});

/** The page shows it and the server sends it. Both take the facts from here, so nothing else can get into the letter. */
export function orderLetter(order: Order, person: Person, kind: "defect" | "missing"): LetterDraft | null {
  const delivered = order.status === "delivered";
  if (order.status === "cancelled" || delivered !== (kind === "defect")) return null;
  const parcel = order.shipments.find((s) => s.status !== "delivered") ?? order.shipments[0];
  return {
    kind,
    language: languageOf(person),
    today: person.today,
    facts: {
      ...base(order, person),
      products: order.items.map((i) => ({ name: i.name, quantity: i.quantity })),
      ...(kind === "missing" && {
        expectedOn: parcel?.estimatedOn,
        parcel: parcel?.trackingNumber
          ? [parcel.carrier === "other" ? "" : carrierName(parcel.carrier), parcel.trackingNumber]
              .filter(Boolean)
              .join(" ")
          : null,
        lastStatus: parcel?.events.find((e) => e.source === "carrier" && e.description)?.description,
      }),
    },
  };
}

/** The one letter that fits where the return stands. */
export function returnLetter(record: ReturnRecord, order: Order, person: Person): LetterDraft | null {
  const { today } = person;
  const next =
    record.status === "initiated" ? nextReturnStep(record, order.returnWindow, order.withdrawalUntil, today) : null;
  const complete = record.status === "refunded" && moneyState(record, today) === "none";
  // Also where the shop's own return is the usual way: whoever wants to withdraw in writing can.
  const inTime = order.withdrawalUntil !== null && today <= order.withdrawalUntil;
  const withdraws = next?.step === "declare" || (next?.step === "send" && !next.declared && inTime);
  const kind = withdraws ? "withdrawal" : complete ? null : refundLetter(record);
  if (!kind) return null;
  return {
    kind,
    language: languageOf(person),
    today,
    facts: {
      ...base(order, person),
      products: record.items,
      declaredOn: record.declaredOn,
      sentOn: record.shippedOn,
      askedOn: record.askedOn,
      receivedOn: record.refund?.receivedOn,
      expectedMinor: record.refund?.expectedMinor,
      receivedMinor: record.refund?.receivedMinor,
      parcel: [record.carrier === "Other" ? null : record.carrier, record.trackingNumber].filter(Boolean).join(" "),
      law: quotesTheLaw({
        country: person.country,
        declaredOn: record.declaredOn,
        sentOn: record.shippedOn,
        withdrawalUntil: order.withdrawalUntil,
        today,
      }),
    },
  };
}
