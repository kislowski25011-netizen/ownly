import type { Translate } from "@/i18n/translate";
import { monthRange, shiftMonth, type IsoDate } from "@/lib/dates";
import { formatDate, formatMonth } from "@/lib/format";
import type { Guarantee, Lookups, OrderFacts } from "./lookups";
import type { RecordLink } from "./records";
import { searchWords, subjectWords } from "./words";

export type Intent =
  | { kind: "latest_order" }
  | { kind: "missing_parcel" }
  | { kind: "in_transit" }
  | { kind: "broken" }
  | { kind: "returnable" }
  | { kind: "money_arrived" }
  | { kind: "open_refunds" }
  | { kind: "spending"; month: "current" | "previous" }
  | { kind: "documents"; query: string }
  | { kind: "warranties" }
  | { kind: "orders"; query: string }
  | { kind: "unknown" };

/**
 * Recognises the common questions in English and German without any AI. Anything else is "unknown", never a guess.
 * The order matters: "kaputt" together with "zurückgeben" is about something broken.
 */
export function detectIntent(question: string): Intent {
  const q = question.toLowerCase();
  const has = (pattern: RegExp) => pattern.test(q);
  const query = () => subjectWords(question).join(" ");
  // Changing something is not what this can do. Reading "delete" as a search would look like an answer.
  if (has(/\b(lösch|storniere?|änder|kündig|delete|cancel|change)/)) return { kind: "unknown" };
  if (has(/warrant|guarantee|garantie|gewährleistung/)) return { kind: "warranties" };
  if (has(/spen[dt]\b|spending|budget|ausgegeben|ausgaben/))
    return { kind: "spending", month: has(/last month|letzte[nrm]? monat|vormonat/) ? "previous" : "current" };
  if (
    has(
      /kaputt|defekt|beschädigt|funktioniert nicht|geht nicht( mehr)?\b|reklam|\bbroken?\b|defect|damaged|(doesn't|does not|don't) work|stopped working/,
    )
  )
    return { kind: "broken" };
  if (
    has(
      /(nicht|nie|noch nichts?) (angekommen|gekommen|da\b|geliefert|erhalten)|wo bleibt|paket (fehlt|weg|verschwunden|verloren)|(not|never|hasn't|n't) (arrived?|come|been delivered)|(missing|lost) (parcel|package)/,
    ) &&
    !has(/geld|erstattung|refund|money/)
  )
    return { kind: "missing_parcel" };
  if (
    has(
      /gutschrift|gutgeschrieben|teilerstattung|(€|euro|geld)[^?]*(zurückbekommen|zurückgekommen|erhalten)|(got|received)[^?]*(€|euros?|money)[^?]*back|partial refund/,
    ) &&
    !has(/\bwann\b|\bwhen\b|noch nicht|nicht zurück|\bnot\b/)
  )
    return { kind: "money_arrived" };
  if (has(/refund|erstattung|erstattet|geld[^?]*zurück|zurück[^?]*geld|money[^?]*back/))
    return { kind: "open_refunds" };
  if (
    has(
      /still return|can i return|returnable|send back|send [^?]* back|zurückgeben|zurückschicken|zurücksenden|rückgabe|umtausch|return (window|deadline)/,
    )
  )
    return { kind: "returnable" };
  if (has(/invoice|receipt|rechnung|quittung|beleg|document|dokument/)) return { kind: "documents", query: query() };
  if (has(/(latest|last|newest|letzte|neueste)\w*\s+(order|purchase|bestellung)/)) return { kind: "latest_order" };
  if (
    has(
      /on the way|in transit|arriv|deliver|parcel|package|unterwegs|paket|lieferung|geliefert|sendung|(kommt|kommen) .*\ban\b/,
    )
  )
    return { kind: "in_transit" };
  if (has(/\b(orders?|purchases?|bought|buy|bestellung(en)?|bestellt|gekauft|einkäufe?|find|finde)\b/))
    return { kind: "orders", query: query() };
  return { kind: "unknown" };
}

const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");
const paragraphs = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join("\n\n");
type Answer = { text: string; records: RecordLink[] };
/** More lines are not read on a phone. The rest is one tap away. */
const MOST = 6;

export async function answerBuiltin(
  question: string,
  lookups: Lookups,
  context: { today: IsoDate; locale: string; t: Translate },
): Promise<Answer> {
  const day = (d: string) => formatDate(d, context.locale);
  const { t } = context;
  const orders = (n: number) => t.count(n, "1 order", "{n} orders");
  const quoted = (words: string) => (t.language === "de" ? `„${words}“` : `"${words}"`);
  const intent = detectIntent(question);
  const words = subjectWords(question);
  // Searched in small letters, but repeated the way it was written: "Wasserkocher".
  const asWritten = words
    .map((word) => question.slice(question.toLowerCase().indexOf(word)).slice(0, word.length))
    .join(" ");

  /** The orders a question is about, by the words in it. Null when it names none. */
  const named = async (from: OrderFacts[] | null, search = words) => {
    const found = await searchWords(search, async (query) => {
      const { data, records } = await lookups.findOrders({ query });
      const inside = from ? data.orders.filter((o) => from.some((f) => f.ref === o.ref)) : data.orders;
      return {
        total: inside.length,
        orders: inside,
        records: records.filter((r) => inside.some((o) => o.ref === r.ref)),
      };
    });
    return found;
  };
  const noMatch = (): Answer => ({
    text: `${t("I found nothing saved for {words}.", { words: quoted(asWritten) })} ${t("Try the name of the product or the shop, the way you saved it.")}`,
    records: [],
  });
  const windowLine = (o: OrderFacts) => {
    const name = `${o.shop}, ${o.products[0]?.replace(/^1 x /, "")}`;
    const { deadline, state, estimated } = o.return_window;
    if (!deadline)
      return state === "waiting"
        ? t("{name}: the return window starts with the delivery.", { name })
        : t("{name}: no return date is known. Look in the order.", { name });
    const values = { name, date: day(deadline) };
    if (state === "passed")
      return estimated
        ? t("{name}: the return window ended on {date} (estimated).", values)
        : t("{name}: the return window ended on {date}.", values);
    return estimated
      ? t("{name}: you can probably return it until {date} (estimated).", values)
      : t("{name}: you can return it until {date}.", values);
  };
  const estimateNote = t(
    "Estimated dates come from general return periods. Check the shop's policy before you rely on them.",
  );
  const coverLines = (g: Guarantee) => {
    const lines = g.saved.map((w) => {
      const values = { name: w.product ?? g.product, kind: w.kind, date: day(w.ends_on) };
      return w.ended ? t("{name}: {kind}, ended on {date}.", values) : t("{name}: {kind} until {date}.", values);
    });
    const values = { name: g.product, shop: g.shop };
    const rights = g.legal_rights_estimate;
    if (rights) {
      const dated = { ...values, date: day(rights.at_least_until) };
      const first = g.saved.length ? null : t("{name}: no warranty is saved.", values);
      const second = rights.ended
        ? t("The 2 years of legal rights against {shop} probably ended on {date} (estimated).", dated)
        : t("Your legal rights against {shop} usually last until at least {date} (estimated).", dated);
      lines.push(first ? `${first} ${second}` : `${values.name}: ${second}`);
    } else if (g.no_estimate_because === "not delivered" && !g.saved.length)
      lines.push(
        t("{name}: no warranty is saved. The 2 years of legal rights usually start with the delivery.", values),
      );
    else if (!g.saved.length)
      lines.push(t("{name}: no warranty is saved, and OWNLY AI cannot estimate anything here.", values));
    return lines;
  };
  const rightsNote = t(
    "Estimated means: 2 years from delivery, for new goods from a business. The guarantee of a manufacturer is separate, and its papers say how long it lasts.",
  );

  const cover = async (intro?: string): Promise<Answer> => {
    const asked = await searchWords(words, async (query) => {
      const { data, records } = await lookups.guarantees({ query });
      return { total: data.total, purchases: data.purchases, records };
    });
    if (words.length && !asked) return noMatch();
    let shown: Guarantee[];
    let records: RecordLink[];
    if (asked) ({ purchases: shown, records } = asked);
    else {
      const all = await lookups.guarantees({});
      if (!all.data.total) return { text: t("You have no orders in OWNLY AI yet."), records: [] };
      const next = (g: Guarantee) =>
        [
          ...g.saved.filter((w) => !w.ended).map((w) => w.ends_on),
          g.legal_rights_estimate?.ended === false && g.legal_rights_estimate.at_least_until,
        ]
          .filter((d): d is string => Boolean(d))
          .sort()[0];
      shown = all.data.purchases.filter(next).sort((a, b) => next(a)!.localeCompare(next(b)!));
      records = all.records;
      if (!shown.length) shown = all.data.purchases;
    }
    const top = shown.slice(0, MOST);
    return {
      text: paragraphs(
        intro ?? (!asked && top.length > 1 && t("What ends first is at the top:")),
        list(top.flatMap(coverLines)),
        top.some((g) => g.legal_rights_estimate) && rightsNote,
      ),
      records: top.flatMap((g) => records.find((r) => r.ref === g.ref) ?? []),
    };
  };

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
    case "missing_parcel":
    case "in_transit": {
      const [ordered, shipped] = await Promise.all([
        lookups.findOrders({ status: "ordered" }),
        lookups.findOrders({ status: "shipped" }),
      ]);
      const all = [...shipped.data.orders, ...ordered.data.orders];
      if (!all.length) return { text: t("Nothing is on its way right now."), records: [] };
      const about = await named(all);
      const open = about?.orders ?? all;
      const links = [...shipped.records, ...ordered.records].filter((r) => open.some((o) => o.ref === r.ref));
      if (intent.kind === "missing_parcel")
        return {
          text: paragraphs(
            `${t("Not delivered yet: {orders}", { orders: orders(open.length) })}\n${list(open.slice(0, MOST).map((o) => `${o.shop}: ${o.products[0]}, ${o.ordered_on ? t("ordered on {date}", { date: day(o.ordered_on) }) : t("order date not given")}`))}`,
            t(
              "If a parcel stays missing, write to the shop, not to the parcel service. Until you have the goods, the risk is usually with the shop.",
            ),
          ),
          records: links.slice(0, MOST),
        };
      return {
        text: `${t("Not delivered yet: {orders}", { orders: orders(open.length) })}\n${list(open.map((o) => `${o.shop}: ${o.products[0]}, ${o.status}${o.parcels[0]?.expected_on ? `, ${t("expected {date}", { date: day(o.parcels[0].expected_on) })}` : ""}`))}`,
        records: links,
      };
    }
    case "returnable": {
      const about = await named(null);
      if (words.length && !about) return noMatch();
      if (about) {
        const top = about.orders.filter((o) => o.return_window.state !== "none").slice(0, MOST);
        if (!top.length) return noMatch();
        return {
          text: paragraphs(
            list(top.map(windowLine)),
            top.some((o) => o.return_window.estimated && o.return_window.state !== "passed") && estimateNote,
          ),
          records: about.records.filter((r) => top.some((o) => o.ref === r.ref)),
        };
      }
      const { data, records } = await lookups.returnable();
      if (!data.orders.length)
        return { text: t("No order has an open return window that OWNLY AI knows of."), records: [] };
      const estimated = data.orders.some((o) => o.return_window.estimated);
      return {
        text: paragraphs(
          `${t("You can probably still return this: {orders}", { orders: orders(data.orders.length) })}\n${list(data.orders.map((o) => `${o.shop}: ${o.products[0]}, ${t("until {date}", { date: day(o.return_window.deadline!) })}${o.return_window.estimated ? ` ${t("(estimated)")}` : ""}`))}`,
          estimated && estimateNote,
        ),
        records,
      };
    }
    case "broken": {
      if (!words.length)
        return {
          text: t(
            "What is broken? Name the product or the shop, and I look up until when it is covered and where the invoice is.",
          ),
          records: [],
        };
      const answer = await cover();
      if (!answer.records.length) return answer;
      return {
        ...answer,
        text: paragraphs(
          answer.text,
          t(
            "For legal rights write to the shop, not to the manufacturer. The invoice is in the order, if you added one.",
          ),
        ),
      };
    }
    case "money_arrived": {
      const { data, records } = await lookups.returns({ onlyOpen: true });
      const latest = data.returns.length ? null : await lookups.findOrders({ limit: 3 });
      return {
        text: paragraphs(
          t("I can only read, so please enter it yourself."),
          t("Money for something you sent back belongs to the return. Money without a return belongs to the order."),
          data.returns.length > 0 && t("These returns are still waiting for money:"),
        ),
        records: data.returns.length ? records : (latest?.records ?? []),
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
      // "invoice" in the question means the kind of file. Without a hit any file of that purchase will do.
      const wantsInvoice = /invoice|receipt|rechnung|quittung|beleg/i.test(question);
      const search = (kind?: string) =>
        searchWords(words, async (query) => {
          const { data, records } = await lookups.documents({ query, kind });
          return { total: data.documents.length, data, records };
        });
      const kind = wantsInvoice ? "invoice" : undefined;
      const found = words.length
        ? ((await search(kind)) ?? (kind ? await search() : null))
        : await lookups.documents({ kind });
      const { data, records } = found ?? { data: { documents: [] }, records: [] };
      if (!data.documents.length)
        return {
          text: intent.query ? noMatch().text : t("You have no documents yet."),
          records: [],
        };
      return {
        text: `${intent.query ? `${quoted(intent.query)}: ` : ""}${t.count(data.documents.length, "1 document found.", "{n} documents found.")}`,
        records,
      };
    }
    case "warranties":
      return cover();
    case "orders": {
      const asked = intent.query;
      const byCategory = asked
        ? await lookups.findOrders({ category: asked.replace(/^tech(nology)?$/, "electronics") })
        : null;
      const byWords = async () => {
        if (!asked) return lookups.findOrders({});
        return searchWords(words, async (query) => {
          const { data, records } = await lookups.findOrders({ query });
          return { total: data.total, data, records };
        });
      };
      const found = byCategory?.data.total ? byCategory : await byWords();
      if (!found?.data.total)
        return asked ? noMatch() : { text: t("You have no orders in OWNLY AI yet."), records: [] };
      return {
        text: `${asked ? `${quoted(asked)}: ` : ""}${t.count(found.data.total, "1 order found.", "{n} orders found.")}${found.data.total > found.records.length ? ` ${t("Here are the latest {n}.", { n: found.records.length })}` : ""}`,
        records: found.records,
      };
    }
    default:
      return {
        text: `${t("I cannot answer that yet. I only read what you saved here, and I understand questions like these:")}\n${list(
          [
            t("Where is my latest order?"),
            t("What can I still return?"),
            t("Until when do I have a warranty?"),
            t("Which refunds are still open?"),
            t("How much did I spend this month?"),
          ],
        )}`,
        records: [],
      };
  }
}
