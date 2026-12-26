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
  "a an all and any are bestellung bestellungen bei can das dem den der die do does ein eine find for from get give have i invoice invoices in is me mein meine meinen mir my of on order orders purchase purchases receipt receipts rechnung rechnungen show the to und von what where which wo zeig zeige finde alle did buy bought at please bitte".split(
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
  if (has(/refund|erstattung|geld zurück|money back/)) return { kind: "open_refunds" };
  if (
    has(/still return|can i return|returnable|send back|zurückgeben|zurückschicken|rückgabe|return (window|deadline)/)
  )
    return { kind: "returnable" };
  if (has(/spen[dt]|spending|budget|ausgegeben|ausgaben/))
    return { kind: "spending", month: has(/last month|letzten monat/) ? "previous" : "current" };
  if (has(/invoice|receipt|rechnung|beleg|document|dokument/))
    return { kind: "documents", query: subject(q.replace(/documents?|dokumente?|belege?/g, " ")) };
  if (has(/(latest|last|newest|letzte|neueste)\w*\s+(order|purchase|bestellung)/)) return { kind: "latest_order" };
  if (has(/on the way|in transit|arriv|deliver|parcel|package|unterwegs|paket|lieferung/))
    return { kind: "in_transit" };
  if (has(/\b(orders?|purchases?|bought|buy|bestellung(en)?|gekauft|find|finde)\b/))
    return { kind: "orders", query: subject(q) };
  return { kind: "unknown" };
}

const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function answerBuiltin(
  question: string,
  lookups: Lookups,
  context: { today: IsoDate; locale: string },
): Promise<{ text: string; records: RecordLink[] }> {
  const day = (d: string) => formatDate(d, context.locale);
  const intent = detectIntent(question);
  switch (intent.kind) {
    case "latest_order": {
      const { data, records } = await lookups.findOrders({ limit: 1 });
      const o = data.orders[0];
      if (!o) return { text: "You have no orders in OWNLY AI yet.", records: [] };
      const parcel = o.parcels[0];
      const where = o.delivered_on
        ? `It was delivered on ${day(o.delivered_on)}.`
        : parcel
          ? `The ${parcel.carrier} parcel is marked "${parcel.status}" (${parcel.status_reported_by}).${parcel.expected_on ? ` Expected on ${day(parcel.expected_on)}.` : ""}`
          : `Its status is "${o.status}". No tracking number is saved.`;
      return {
        text: `Your latest order is from ${o.shop}, placed on ${day(o.ordered_on)} for ${o.total}. ${where}`,
        records,
      };
    }
    case "in_transit": {
      const [ordered, shipped] = await Promise.all([
        lookups.findOrders({ status: "ordered" }),
        lookups.findOrders({ status: "shipped" }),
      ]);
      const orders = [...shipped.data.orders, ...ordered.data.orders];
      if (!orders.length) return { text: "Nothing is on its way right now.", records: [] };
      return {
        text: `${count(orders.length, "order")} not delivered yet:\n${list(orders.map((o) => `${o.shop}: ${o.products[0]}, ${o.status.toLowerCase()}${o.parcels[0]?.expected_on ? `, expected ${day(o.parcels[0].expected_on)}` : ""}`))}`,
        records: [...shipped.records, ...ordered.records],
      };
    }
    case "returnable": {
      const { data, records } = await lookups.returnable();
      if (!data.orders.length)
        return { text: "No order has an open return window that OWNLY AI knows of.", records: [] };
      const estimated = data.orders.some((o) => o.return_window.estimated);
      return {
        text: `You can probably still return ${count(data.orders.length, "order")}:\n${list(data.orders.map((o) => `${o.shop}: ${o.products[0]}, until ${day(o.return_window.deadline!)}${o.return_window.estimated ? " (estimated)" : ""}`))}${estimated ? "\n\nEstimated dates come from general return periods. Check the shop's policy before you rely on them." : ""}`,
        records,
      };
    }
    case "open_refunds": {
      const { data, records } = await lookups.returns({ onlyOpen: true });
      if (!data.returns.length) return { text: "You have no open returns or refunds.", records: [] };
      return {
        text: `${count(data.returns.length, "return")} still open${data.open_total ? `, ${data.open_total} expected` : ""}:\n${list(data.returns.map((r) => `${r.shop}: ${r.refund_expected ?? "amount unknown"}, ${r.status.toLowerCase()}${r.sent_on ? `, sent ${day(r.sent_on)}` : ""}`))}`,
        records,
      };
    }
    case "spending": {
      const month = intent.month === "previous" ? shiftMonth(context.today.slice(0, 7), -1) : context.today.slice(0, 7);
      const range = monthRange(month);
      const { data, records } = await lookups.spending({ from: range.start, to: range.end });
      const top = data.categories.slice(0, 3).map((c) => `${c.name}: ${c.amount}`);
      return {
        text: `You spent ${data.total} in ${formatMonth(month)} across ${count(data.orders, "order")}.${top.length ? `\n${list(top)}` : ""}${data.other_currencies.length ? `\n\nIn other currencies: ${data.other_currencies.join(", ")}.` : ""}\n\nThis covers orders recorded in OWNLY AI, with received refunds subtracted.`,
        records,
      };
    }
    case "documents": {
      const { data, records } = await lookups.documents({ query: intent.query || undefined });
      if (!data.documents.length)
        return {
          text: intent.query ? `No document matches "${intent.query}".` : "You have no documents yet.",
          records: [],
        };
      return {
        text: `Found ${count(data.documents.length, "document")}${intent.query ? ` for "${intent.query}"` : ""}.`,
        records,
      };
    }
    case "warranties": {
      const { data, records } = await lookups.warranties({ withinDays: 365 });
      if (!data.warranties.length)
        return { text: `No saved warranty ends before ${day(addDays(context.today, 365))}.`, records: [] };
      return {
        text: `${count(data.warranties.length, "warranty", "warranties")} ending within a year:\n${list(data.warranties.map((w) => `${w.product ?? w.shop}: ${w.kind}, until ${day(w.ends_on)}`))}`,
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
        return { text: words ? `No order matches "${words}".` : "You have no orders in OWNLY AI yet.", records: [] };
      return {
        text: `Found ${count(found.data.total, "order")}${words ? ` for "${words}"` : ""}${found.data.total > found.records.length ? `. Here are the latest ${found.records.length}` : ""}.`,
        records: found.records,
      };
    }
    default:
      return {
        text: "I can answer questions about your orders, deliveries, returns, refunds, spending, documents and warranties. For example:\n- Where is my latest order?\n- Which purchases can I still return?\n- How much did I spend this month?",
        records: [],
      };
  }
}
