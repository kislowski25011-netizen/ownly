import type { Message, Translate } from "@/i18n/translate";
import { valueOfRest, windowUnknown, type EventOrder } from "@/features/orders/next-event";
import type { Order } from "@/features/orders/queries";
import { canStillGoBack } from "@/features/returns/pieces";
import { openAmount } from "@/features/returns/refund";
import { daysBetween, type IsoDate } from "@/lib/dates";
import { formatDay, formatLongDay, formatWeekdayName } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import type { Notice } from "./insights";

export type OverviewOrder = Omit<EventOrder, "refunds"> &
  Pick<Order, "id" | "title" | "currency" | "totalMinor"> & {
    retailer: { name: string };
    refunds: Pick<Order["refunds"][number], "returnId" | "status" | "expectedMinor" | "receivedMinor">[];
  };

/** What can be done about the first sentence. The page turns each into at most one main and one second button. */
export type AnswerAction =
  | { type: "ask_for_money"; returnId: string; orderId: string }
  | { type: "open_returns" }
  | { type: "declare"; returnId: string }
  | { type: "send"; returnId: string }
  | { type: "open_order"; orderId: string }
  | { type: "missing"; orderId: string }
  | { type: "delivered"; orderId: string }
  | { type: "confirm_arrival"; orderId: string }
  | { type: "start_return"; orderId: string };

export type OverviewAnswer = {
  first: string;
  second: string | null;
  /** Why, and how sure the dates are. */
  reason: string | null;
  /** Purchases without a return date. Without them "nothing is due" would claim too much. */
  gap: { text: string; href: string } | null;
  action: AnswerAction | null;
  /** The notices behind the first sentence. "Hide" puts them away. */
  keys: string[];
  /** The purchases the two sentences speak about. */
  about: string[];
  /** Everything else that is waiting and is not said above. */
  rest: Notice[];
};

type Input = {
  notices: Notice[];
  /** Notices the person put away. They are not repeated, but "nothing is due" is not claimed either. */
  hidden: ReadonlySet<string>;
  orders: OverviewOrder[];
  today: IsoDate;
  locale: string;
  t: Translate;
};
type Said = { kind: string; text: string; reason: string | null; action: AnswerAction | null; notices: Notice[] };

/** Older purchases without a known return date are not worth asking about any more. */
const ASK_FOR_DATE_DAYS = 100;
/** A return that can wait longer than this is on the horizon, but not in the first sentence. */
const SEND_SOON_DAYS = 5;

const WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"] as const;
const inWords = (n: number, t: Translate) => {
  const word = WORDS[n - 2];
  return word ? t(word) : String(n);
};
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
/** One total, or null when an amount is not known or the currencies differ. */
const total = (parts: { minor: number | null; currency: string }[]) =>
  parts.every((p) => p.minor && p.currency === parts[0]!.currency)
    ? { minor: sum(parts.map((p) => p.minor!)), currency: parts[0]!.currency }
    : null;

/**
 * The first thing on the overview: what needs doing now, in at most two sentences. The most urgent notice gives the
 * first one, the next notice of another kind the second. "Nothing is due" is only said when it is true.
 */
export function buildAnswer({ notices, hidden, orders, today, locale, t }: Input): OverviewAnswer {
  const visible = notices.filter((n) => !hidden.has(n.key));
  const order = (id?: string) => orders.find((o) => o.id === id);
  const money = (m: { minor: number; currency: string }) => formatMoney(m.minor, m.currency, locale);
  const of = (...topics: Notice["topic"][]) => visible.filter((n) => topics.includes(n.topic));
  /** "Thursday" within six days, otherwise "14 January". */
  const until = (date: IsoDate) => {
    const days = daysBetween(today, date);
    return days === 1
      ? t("tomorrow")
      : days <= 6
        ? formatWeekdayName(date, locale)
        : formatLongDay(date, locale, today);
  };
  /** English needs "on" before a day, but not before "tomorrow". German "bis" fits both. */
  const by = (date: IsoDate, plain: Message, tomorrow: Message, now: Message, values: Record<string, string>) => {
    const days = daysBetween(today, date);
    if (days <= 0) return t.known(now, values);
    return days === 1 ? t.known(tomorrow, values) : t.known(plain, { ...values, day: until(date) });
  };
  const estimate = (list: OverviewOrder[]) => {
    const guessed = list.filter((o) => o.returnWindow.estimated);
    if (guessed.length === 0) return null;
    const shops = [...new Set(guessed.map((o) => o.retailer.name))];
    if (guessed.length < list.length || shops.length > 3) return t("Some dates are estimated.");
    if (guessed.every((o) => o.returnWindow.basis === "retailer"))
      return t("Deadlines estimated from the usual rules of {shops}.", {
        shops: new Intl.ListFormat(t.language, { type: "conjunction" }).format(shops),
      });
    if (guessed.every((o) => o.returnWindow.basis === "withdrawal"))
      return t("Deadlines estimated from the general 14-day withdrawal period.");
    return guessed.length === 1 ? t("The date is estimated.") : t("The dates are estimated.");
  };

  const said: Said[] = [];

  const refunds = of("refund");
  if (refunds.length === 1) {
    const [n] = refunds;
    const o = order(n!.orderId);
    const open = openAmount(o?.refunds.find((r) => r.returnId === n!.returnId));
    said.push({
      kind: "refund",
      text:
        o && open > 0
          ? t("{amount} from {shop} is still missing.", {
              amount: money({ minor: open, currency: o.currency }),
              shop: o.retailer.name,
            })
          : capital(`${n!.title}.`),
      reason: o ? `${o.title}: ${n!.detail}` : n!.detail,
      action: o ? { type: "ask_for_money", returnId: n!.returnId!, orderId: o.id } : { type: "open_returns" },
      notices: refunds,
    });
  } else if (refunds.length > 1) {
    const all = total(
      refunds.map((n) => {
        const o = order(n.orderId);
        return {
          minor: openAmount(o?.refunds.find((r) => r.returnId === n.returnId)) || null,
          currency: o?.currency ?? "",
        };
      }),
    );
    const n = inWords(refunds.length, t);
    said.push({
      kind: "refund",
      text: capital(
        all
          ? t("{amount} from {n} returns is still missing.", { amount: money(all), n })
          : t("The money from {n} returns is still missing.", { n }),
      ),
      reason: null,
      action: { type: "open_returns" },
      notices: refunds,
    });
  }

  const send = of("declare", "send").find(
    (n) =>
      n.topic === "declare" ||
      (n.date !== null && daysBetween(today, n.date) <= SEND_SOON_DAYS) ||
      n.urgency === "high",
  );
  if (send) {
    const shop = order(send.orderId)?.retailer.name ?? "";
    const guessed = send.estimated ? t("The date is estimated.") : null;
    if (send.topic === "declare" && send.date)
      said.push({
        kind: "return",
        text: by(
          send.date,
          "Tell {shop} by {day} that you are withdrawing.",
          "Tell {shop} by tomorrow that you are withdrawing.",
          "Tell {shop} today that you are withdrawing.",
          { shop },
        ),
        reason: [guessed, t("Just sending it back is not enough.")].filter(Boolean).join(" "),
        action: { type: "declare", returnId: send.returnId! },
        notices: [send],
      });
    else
      said.push({
        kind: "return",
        text:
          send.date && send.date >= today
            ? by(
                send.date,
                "Send your return to {shop} by {day}.",
                "Send your return to {shop} by tomorrow.",
                "Send your return to {shop} today.",
                { shop },
              )
            : t("Your return to {shop} has not been sent.", { shop }),
        reason: send.date && send.date >= today ? guessed : send.detail,
        action: { type: "send", returnId: send.returnId! },
        notices: [send],
      });
  }

  const parcel =
    of("problem")[0] ??
    of("missing")[0] ??
    of("pickup")[0] ??
    of("arrived")[0] ??
    of("late_parcel")[0] ??
    of("ask_arrival")[0];
  if (parcel) {
    const o = order(parcel.orderId);
    const product = o?.title ?? "";
    const orderId = parcel.orderId!;
    const texts: Partial<Record<Notice["topic"], [string, AnswerAction]>> = {
      problem: [t("There is a problem with the delivery of {product}.", { product }), { type: "open_order", orderId }],
      pickup: [t("{product} is ready for pickup.", { product }), { type: "delivered", orderId }],
      arrived: [parcel.title, { type: "confirm_arrival", orderId }],
      missing: [`${parcel.title}.`, { type: "missing", orderId }],
      late_parcel: [t("Has {product} arrived?", { product }), { type: "delivered", orderId }],
      ask_arrival: [t("Has {product} arrived?", { product }), { type: "delivered", orderId }],
    };
    const [text, action] = texts[parcel.topic]!;
    const asks = parcel.topic === "late_parcel" || parcel.topic === "ask_arrival";
    said.push({
      kind: "delivery",
      text,
      reason: asks
        ? parcel.date
          ? t("It was expected on {date}.", { date: formatDay(parcel.date, locale, today) })
          : t("Ordered on {date}.", { date: formatDay(o!.orderedOn, locale, today) })
        : parcel.topic === "problem" || parcel.topic === "pickup"
          ? parcel.detail === product
            ? null
            : `${parcel.detail}.`
          : parcel.detail,
      action,
      notices: [parcel],
    });
  }

  const closing = of("window")
    .flatMap((n) => {
      const o = order(n.orderId);
      return o ? [{ n, o }] : [];
    })
    .sort((a, b) => a.o.returnWindow.deadline!.localeCompare(b.o.returnWindow.deadline!));
  const open = orders
    .filter(canStillGoBack)
    .sort((a, b) => a.returnWindow.deadline!.localeCompare(b.returnWindow.deadline!));
  const worth = (list: OverviewOrder[]) => total(list.map((o) => ({ minor: valueOfRest(o), currency: o.currency })));
  if (closing.length === 1) {
    const { o, n } = closing[0]!;
    const all = worth([o]);
    const values: Record<string, string> = all ? { amount: money(all) } : { product: o.title };
    const last = o.returnWindow.deadline!;
    said.push({
      kind: "window",
      text: all
        ? by(
            last,
            "You can still return {amount} until {day}.",
            "You can still return {amount} until tomorrow.",
            "Today is the last day to return {amount}.",
            values,
          )
        : by(
            last,
            "The return window for {product} ends on {day}.",
            "The return window for {product} ends tomorrow.",
            "The return window for {product} ends today.",
            values,
          ),
      reason: [all && `${o.title}, ${o.retailer.name}.`, estimate([o])].filter(Boolean).join(" ") || null,
      action: { type: "start_return", orderId: o.id },
      notices: [n],
    });
  } else if (closing.length > 1) {
    const list = closing.map((c) => c.o);
    const all = worth(list);
    const values: Record<string, string> = { n: inWords(list.length, t), ...(all ? { amount: money(all) } : {}) };
    const last = list.at(-1)!.returnWindow.deadline!;
    said.push({
      kind: "window",
      text: capital(
        all
          ? by(
              last,
              "{n} return windows worth {amount} end by {day}.",
              "{n} return windows worth {amount} end by tomorrow.",
              "{n} return windows worth {amount} end today.",
              values,
            )
          : by(
              last,
              "{n} return windows end by {day}.",
              "{n} return windows end by tomorrow.",
              "{n} return windows end today.",
              values,
            ),
      ),
      reason: estimate(list),
      action: { type: "open_returns" },
      notices: closing.map((c) => c.n),
    });
  }

  const unknown = orders.filter(
    (o) => windowUnknown(o) && daysBetween(o.deliveredOn ?? o.orderedOn, today) <= ASK_FOR_DATE_DAYS,
  );
  const gap = unknown.length
    ? {
        text: capital(
          t.count(
            unknown.length,
            "The return date of 1 order is missing.",
            "The return date of {n} orders is missing.",
          ),
        ),
        href:
          unknown.length > 1
            ? "/orders?status=delivered"
            : unknown[0]!.returnWindow.askSeller
              ? `/orders/${unknown[0]!.id}`
              : `/orders/${unknown[0]!.id}/edit`,
      }
    : null;

  const [first, second] = said;
  const used = new Set([first, second].flatMap((s) => s?.notices ?? []));
  const rest = visible.filter((n) => !used.has(n) && n.kind !== "budget" && n.kind !== "review");
  if (first)
    return {
      first: first.text,
      second: second?.text ?? null,
      reason:
        [first.reason, second?.kind === "window" && estimate(closing.map((c) => c.o))].filter(Boolean).join(" ") ||
        null,
      gap,
      action: first.action,
      keys: first.notices.map((n) => n.key),
      about: [...used].flatMap((n) => n.orderId ?? []),
      rest,
    };

  // Something was put away, so it is still open: then this must not say that nothing is.
  const putAway = notices.some((n) => hidden.has(n.key) && n.kind !== "budget" && n.kind !== "review");
  const calm = putAway || rest.length > 0 ? t("Nothing else is due today.") : t("Nothing is due today.");
  const nearest = open[0];
  const nearestWorth = nearest ? worth([nearest]) : null;
  const windowText = !nearest
    ? gap
      ? t("No known return window is open.")
      : t("No return window is open right now.")
    : open.length === 1 && nearestWorth
      ? by(
          nearest.returnWindow.deadline!,
          "You can still return {amount} until {day}.",
          "You can still return {amount} until tomorrow.",
          "Today is the last day to return {amount}.",
          { amount: money(nearestWorth) },
        )
      : by(
          nearest.returnWindow.deadline!,
          "The next return window ends on {day}.",
          "The next return window ends tomorrow.",
          "The next return window ends today.",
          {},
        );
  return {
    first: calm,
    second: windowText,
    reason: nearest ? estimate([nearest]) : null,
    gap,
    action: null,
    keys: [],
    about: [],
    rest,
  };
}
