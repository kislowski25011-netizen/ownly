import type { Translate } from "@/i18n/translate";
import { addDays, monthRange, shiftMonth, type IsoDate } from "@/lib/dates";
import { formatDate, formatMonth } from "@/lib/format";
import type { Lookups } from "./lookups";
import type { RecordLink } from "./records";

export type Intent =
  | { kind: "latest_order" }
  | { kind: "in_transit" }
  | { kind: "returnable" }
  | { kind: "open_refunds" }
  | { kind: "spending"; month: "current" | "previous" }
  | { kind: "documents"; query: string }
  | { kind: "warranties" }
  | { kind: "orders"; query: string }
  | { kind: "unknown" };

const STOP_WORDS = new Set(
  "a an all and any are bestellung bestellungen bei can das dem den der die do does ein eine find for from get give have i invoice invoices in is me mein meine meinen mir my of on order orders purchase purchases receipt receipts rechnung rechnungen show the to und von what where which wo zeig zeige finde alle did buy bought at please bitte für nach ich habe hab haben noch kann welche welcher welches wie viel viele gekauft bestellt von vom beim im am".split(
    " ",
  ),
);
const subject = (text: string) =>
  text
    .toLowerCase()
    .replace(/[?!.,"']/g, " ")
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .join(" ")
    .trim();

/** Recognises the common questions in English and German without any AI. Anything else is "unknown", never a guess. */
export function detectIntent(question: string): Intent {
  const q = question.toLowerCase();
  const has = (pattern: RegExp) => pattern.test(q);
  if (has(/warrant|guarantee|garantie|gewährleistung/)) return { kind: "warranties" };
  if (has(/refund|erstattung|erstattet|geld zurück|money back/)) return { kind: "open_refunds" };
  if (
    has(
      /still return|can i return|returnable|send back|zurückgeben|zurückschicken|zurücksenden|rückgabe|umtausch|return (window|deadline)/,
    )
  )
    return { kind: "returnable" };
  if (has(/spen[dt]|spending|budget|ausgegeben|ausgaben/))
    return { kind: "spending", month: has(/last month|letzte[nrm]? monat|vormonat/) ? "previous" : "current" };
  if (has(/invoice|receipt|rechnung|beleg|document|dokument/))
    return { kind: "documents", query: subject(q.replace(/documents?|dokumente?|belege?/g, " ")) };
  if (has(/(latest|last|newest|letzte|neueste)\w*\s+(order|purchase|bestellung)/)) return { kind: "latest_order" };
  if (
    has(
      /on the way|in transit|arriv|deliver|parcel|package|unterwegs|paket|lieferung|geliefert|sendung|(kommt|kommen) .*\ban\b/,
    )
  )
    return { kind: "in_transit" };
  if (has(/\b(orders?|purchases?|bought|buy|bestellung(en)?|bestellt|gekauft|einkäufe?|find|finde)\b/))
    return { kind: "orders", query: subject(q) };
  return { kind: "unknown" };
}

const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

export async function answerBuiltin(
  question: string,
  lookups: Lookups,
  context: { today: IsoDate; locale: string; t: Translate },
): Promise<{ text: string; records: RecordLink[] }> {
  const day = (d: string) => formatDate(d, context.locale);
  const { t } = context;
  const orders = (n: number) => t.count(n, "1 order", "{n} orders");
  const quoted = (words: string) => `"${words}"`;
  const intent = detectIntent(question);
  switch (intent.kind) {
    case "latest_order": {
      const { data, records } = await lookups.findOrders({ limit: 1 });
      const o = data.orders[0];
      if (!o) return { text: t("You have no orders in OWNLY AI yet."), records: [] };
      const parcel = o.parcels[0];
      const where = o.delivered_on
        ? t("It was delivered on {date}.", { date: day(o.delivered_on) })
        : parcel
          ? [
              t("The {carrier} parcel has the status {status} ({source}).", {
                carrier: parcel.carrier,
                status: quoted(parcel.status),
                source: parcel.status_reported_by,
              }),
              parcel.expected_on && t("Expected on {date}.", { date: day(parcel.expected_on) }),
            ]
              .filter(Boolean)
              .join(" ")
          : t("Its status is {status}. No tracking number is saved.", { status: quoted(o.status) });
      return {
        text: `${
          o.ordered_on
            ? t("Your latest order is from {shop}, placed on {date} for {total}.", {
                shop: o.shop,
                date: day(o.ordered_on),
                total: o.total,
              })
            : t("Your latest order is from {shop} for {total}.", { shop: o.shop, total: o.total })
        } ${where}`,
        records,
      };
    }
    case "in_transit": {
      const [ordered, shipped] = await Promise.all([
        lookups.findOrders({ status: "ordered" }),
        lookups.findOrders({ status: "shipped" }),
      ]);
      const open = [...shipped.data.orders, ...ordered.data.orders];
      if (!open.length) return { text: t("Nothing is on its way right now."), records: [] };
      return {
        text: `${t("Not delivered yet: {orders}", { orders: orders(open.length) })}\n${list(open.map((o) => `${o.shop}: ${o.products[0]}, ${o.status}${o.parcels[0]?.expected_on ? `, ${t("expected {date}", { date: day(o.parcels[0].expected_on) })}` : ""}`))}`,
        records: [...shipped.records, ...ordered.records],
      };
    }
    case "returnable": {
      const { data, records } = await lookups.returnable();
      if (!data.orders.length)
        return { text: t("No order has an open return window that OWNLY AI knows of."), records: [] };
      const estimated = data.orders.some((o) => o.return_window.estimated);
      return {
        text: `${t("You can probably still return this: {orders}", { orders: orders(data.orders.length) })}\n${list(data.orders.map((o) => `${o.shop}: ${o.products[0]}, ${t("until {date}", { date: day(o.return_window.deadline!) })}${o.return_window.estimated ? ` ${t("(estimated)")}` : ""}`))}${estimated ? `\n\n${t("Estimated dates come from general return periods. Check the shop's policy before you rely on them.")}` : ""}`,
        records,
      };
    }
    case "open_refunds": {
      const { data, records } = await lookups.returns({ onlyOpen: true });
      if (!data.returns.length) return { text: t("You have no open returns or refunds."), records: [] };
      return {
        text: `${t.count(data.returns.length, "1 return is still open", "{n} returns are still open")}${data.open_total ? `, ${t("{amount} expected", { amount: data.open_total })}` : ""}:\n${list(data.returns.map((r) => `${r.shop}: ${r.refund_expected ?? t("amount unknown")}, ${r.status}${r.sent_on ? `, ${t("sent {date}", { date: day(r.sent_on) })}` : ""}`))}`,
        records,
      };
    }
    case "spending": {
      const month = intent.month === "previous" ? shiftMonth(context.today.slice(0, 7), -1) : context.today.slice(0, 7);
      const range = monthRange(month);
      const { data, records } = await lookups.spending({ from: range.start, to: range.end });
      const top = data.categories.slice(0, 3).map((c) => `${c.name}: ${c.amount}`);
      return {
        text: `${t("You spent {total} in {month} ({orders}).", { total: data.total, month: formatMonth(month, "long", context.locale), orders: orders(data.orders) })}${top.length ? `\n${list(top)}` : ""}${data.other_currencies.length ? `\n\n${t("In other currencies: {amounts}.", { amounts: data.other_currencies.join(", ") })}` : ""}\n\n${t("This covers orders recorded in OWNLY AI, with received refunds subtracted.")}`,
        records,
      };
    }
    case "documents": {
      const { data, records } = await lookups.documents({ query: intent.query || undefined });
      if (!data.documents.length)
        return {
          text: intent.query
            ? t("No document matches {words}.", { words: quoted(intent.query) })
            : t("You have no documents yet."),
          records: [],
        };
      return {
        text: `${intent.query ? `${quoted(intent.query)}: ` : ""}${t.count(data.documents.length, "1 document found.", "{n} documents found.")}`,
        records,
      };
    }
    case "warranties": {
      const { data, records } = await lookups.warranties({ withinDays: 365 });
      if (!data.warranties.length)
        return {
          text: t("No saved warranty ends before {date}.", { date: day(addDays(context.today, 365)) }),
          records: [],
        };
      return {
        text: `${t.count(data.warranties.length, "1 warranty ends within a year:", "{n} warranties end within a year:")}\n${list(data.warranties.map((w) => `${w.product ?? w.shop}: ${w.kind}, ${t("until {date}", { date: day(w.ends_on) })}`))}`,
        records,
      };
    }
    case "orders": {
      const words = intent.query;
      const byCategory = words
        ? await lookups.findOrders({ category: words.replace(/^tech(nology)?$/, "electronics") })
        : null;
      const found = byCategory?.data.total ? byCategory : await lookups.findOrders({ query: words || undefined });
      if (!found.data.total)
        return {
          text: words
            ? t("No order matches {words}.", { words: quoted(words) })
            : t("You have no orders in OWNLY AI yet."),
          records: [],
        };
      return {
        text: `${words ? `${quoted(words)}: ` : ""}${t.count(found.data.total, "1 order found.", "{n} orders found.")}${found.data.total > found.records.length ? ` ${t("Here are the latest {n}.", { n: found.records.length })}` : ""}`,
        records: found.records,
      };
    }
    default:
      return {
        text: `${t("I can answer questions about your orders, deliveries, returns, refunds, spending, documents and warranties. For example:")}\n${list([t("Where is my latest order?"), t("What can I still return?"), t("How much did I spend this month?")])}`,
        records: [],
      };
  }
}
