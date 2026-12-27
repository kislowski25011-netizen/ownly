import type { Translate } from "@/i18n/translate";
import { nextReturnStep } from "@/features/returns/lifecycle";
import { canStillGoBack } from "@/features/returns/pieces";
import { moneyState, openAmount } from "@/features/returns/refund";
import { allArrived, DELIVERY_DAYS } from "@/features/tracking/arrival";
import { addDays, daysBetween, type IsoDate } from "@/lib/dates";
import { formatDate, formatDay, formatWeekday } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Order } from "./queries";

type AnswerOrder = Pick<
  Order,
  | "status"
  | "orderedOn"
  | "orderedOnKnown"
  | "deliveredOn"
  | "keptOn"
  | "openPieces"
  | "returnWindow"
  | "withdrawalUntil"
  | "rights"
  | "currency"
> & {
  retailer: { name: string };
  returns: Pick<Order["returns"][number], "id" | "status" | "createdAt" | "declaredOn" | "shippedOn" | "askedOn">[];
  refunds: Pick<Order["refunds"][number], "returnId" | "status" | "expectedMinor" | "receivedMinor">[];
  shipments: Pick<Order["shipments"][number], "status" | "estimatedOn">[];
};

/** One situation at a time. The page turns each into exactly one main button. */
export type Answer = {
  situation:
    | "cancelled"
    | "confirm_arrival"
    | "overdue"
    | "arriving"
    | "send_return"
    | "ask_for_money"
    | "wait_for_money"
    | "can_return"
    | "kept"
    | "ask_seller"
    | "unknown_period"
    | "has_rights"
    | "nothing";
  title: string;
  reason: string;
  returnId?: string;
};

/** "What can I do now?" for one order. The most urgent thing wins: money and deadlines before waiting. */
export function answerFor(
  order: AnswerOrder,
  { today, locale, t }: { today: IsoDate; locale: string; t: Translate },
): Answer {
  const shop = order.retailer.name;
  const w = order.returnWindow;
  const day = (d: IsoDate) => formatDay(d, locale, today);
  const mark = (text: string, estimated: boolean) => (estimated ? `${text} ${t("(estimated)")}` : text);

  if (order.status === "cancelled")
    return { situation: "cancelled", title: t("This order was cancelled."), reason: t("There is nothing to do.") };

  if (order.status !== "delivered") {
    if (allArrived(order))
      return {
        situation: "confirm_arrival",
        title: t("Has everything arrived?"),
        reason: t("The return window starts with the last item."),
      };
    const age = daysBetween(order.orderedOn, today);
    const expected = order.shipments
      .map((s) => s.estimatedOn)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1);
    if (order.shipments.some((s) => s.status === "problem"))
      return {
        situation: "overdue",
        title: t("There is a problem with the delivery."),
        reason: t("If a parcel is lost on its way, that is usually the shop's problem, not yours."),
      };
    if (order.shipments.some((s) => s.status === "ready_for_pickup"))
      return {
        situation: "arriving",
        title: t("Your parcel is ready for pickup."),
        reason: t("Once you have it, mark the order as delivered. The return window counts from that day."),
      };
    if (expected && expected < today)
      return {
        situation: "overdue",
        title: t("This should have arrived on {date}.", { date: day(expected) }),
        reason: t("Is it here? Then mark it as delivered. If not, ask the shop where it is."),
      };
    if (!expected && order.orderedOnKnown && age > DELIVERY_DAYS)
      return {
        situation: "overdue",
        title: t("This has not arrived after {n} days.", { n: age }),
        reason: t("Unless another date was agreed, shops usually have to deliver within 30 days."),
      };
    return {
      situation: "arriving",
      title: expected
        ? t("This should arrive on {date}.", { date: formatWeekday(expected, locale, today) })
        : t("This has not arrived yet."),
      reason: t("Once you have it, mark the order as delivered. The return window counts from that day."),
    };
  }

  const newest = [...order.returns].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const unsent = newest.find((r) => r.status === "initiated");
  if (unsent) {
    const next = nextReturnStep(unsent, w, order.withdrawalUntil, today);
    const base = { situation: "send_return" as const, returnId: unsent.id };
    if (next.step === "declare")
      return {
        ...base,
        title: t("Tell {shop} by {date} that you are withdrawing.", {
          shop,
          date: formatWeekday(next.by, locale, today),
        }),
        reason: `${next.estimated ? `${t("The date is estimated.")} ` : ""}${t("Just sending it back is not enough.")}`,
      };
    if (next.step === "late")
      return {
        ...base,
        title: t("Your return has not been sent."),
        reason: t("The return window ended on {date}. Ask the shop whether it still accepts the return.", {
          date: mark(day(next.ended), next.estimated),
        }),
      };
    return {
      ...base,
      title: next.by
        ? t("Send your return by {date}.", { date: formatWeekday(next.by, locale, today) })
        : t("Your return has not been sent."),
      reason:
        next.estimated && next.by ? t("The date is estimated.") : t("Mark it as sent, then we watch for the money."),
    };
  }

  const waiting = newest.flatMap((r) => {
    const refund = order.refunds.find((x) => x.returnId === r.id) ?? null;
    const state = moneyState({ ...r, refund }, today);
    return state === "none" ? [] : [{ r, state, open: openAmount(refund) }];
  });
  const late = waiting.find((x) => x.state === "late" || x.state === "short");
  const goesBack = canStillGoBack(order);
  if (late && !(goesBack && w.state === "due_soon"))
    return {
      situation: "ask_for_money",
      returnId: late.r.id,
      title: t("{amount} still missing.", { amount: formatMoney(late.open, order.currency, locale) }),
      reason:
        late.state === "short"
          ? t("Less arrived than you expected. You could ask the shop now.")
          : late.r.askedOn
            ? t("You asked the shop on {date}. A second message with a date can help.", { date: day(late.r.askedOn) })
            : t("Sent back on {date}. It is reasonable to ask the shop now.", { date: day(late.r.shippedOn!) }),
    };

  if (goesBack) {
    const date = formatWeekday(w.deadline!, locale, today);
    const rest = waiting.length > 0 || order.returns.some((r) => r.status === "refunded");
    return {
      situation: "can_return",
      title:
        w.daysLeft === 0
          ? rest
            ? t("You can return the rest until today.")
            : t("You can return this until today.")
          : rest
            ? t("You can return the rest until {date}.", { date })
            : t("You can return this until {date}.", { date }),
      reason: w.explanation,
    };
  }

  if (waiting[0]) {
    const { r, open, state } = waiting[0];
    return {
      situation: "wait_for_money",
      returnId: r.id,
      title: t("{amount} still to come back.", { amount: formatMoney(open, order.currency, locale) }),
      reason:
        state === "asked"
          ? t("You asked the shop on {date}. If nothing arrives by {next}, we remind you on your overview.", {
              date: day(r.askedOn!),
              next: day(addDays(r.askedOn!, 15)),
            })
          : r.shippedOn
            ? t("Sent back on {date}. If nothing arrives by {next}, we remind you on your overview.", {
                date: day(r.shippedOn),
                next: day(addDays(r.shippedOn, 15)),
              })
            : t("Mark the money as arrived when it is there."),
    };
  }

  const rights = order.rights && !order.rights.over ? order.rights : null;
  const until = rights && formatDate(rights.endsOn, locale);
  const later = until
    ? t("If something breaks, you usually have rights against {shop} until at least {date} (estimated).", {
        shop,
        date: until,
      })
    : t("If something breaks, contact {shop} first.", { shop });
  if (order.keptOn)
    return {
      situation: "kept",
      title: t("You are keeping this."),
      reason: `${t("No more reminders about it.")} ${later}`,
    };
  if (order.openPieces === 0)
    return { situation: "nothing", title: t("Everything went back."), reason: t("There is nothing to do.") };
  if (w.askSeller)
    return {
      situation: "ask_seller",
      title: t("Did you buy this from a business?"),
      reason: t("There is no right of withdrawal with private sellers."),
    };
  if (w.state === "unknown")
    return { situation: "unknown_period", title: t("The return window is not known."), reason: w.explanation };
  return {
    situation: "has_rights",
    title:
      w.deadline && w.state === "passed"
        ? t("The return window ended on {date}.", { date: mark(day(w.deadline), w.estimated) })
        : t("Nothing to do right now."),
    reason: later,
  };
}
