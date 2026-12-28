import type { PlainMessage } from "@/i18n/translate";

/** What a mail can be about. Everything else is dropped and never stored. */
export const MAIL_KINDS = [
  "order",
  "invoice",
  "shipping",
  "delivered",
  "return",
  "refund",
  "cancelled",
  "confirmation",
] as const;
export type MailKind = (typeof MAIL_KINDS)[number];

export const MAIL_LABELS: Record<MailKind, PlainMessage> = {
  order: "Order||what an email is about",
  invoice: "Invoice",
  shipping: "On the way",
  delivered: "Delivered",
  return: "Return||what an email is about",
  refund: "Refund||what an email is about",
  cancelled: "Cancelled",
  confirmation: "Set up forwarding",
};

const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})`, "iu");

/** Advertising and questions about an order that name it, but change nothing about it. */
const NOISE = word(
  "bewert|review|rezension|feedback|umfrage|survey|warenkorb|(?:your )?(?:cart|basket)(?!\\p{L})|wunschliste|wishlist|newsletter|wie war|how was|vergessen|spar(?:e|en) |save |\\d{1,2} ?%|rabatt|gutschein(?!\\p{L})|sale(?!\\p{L})|passwor[dt]",
);

/** The first that fits counts, so what happened last in the life of an order stands first. */
const RULES: [MailKind, RegExp][] = [
  ["cancelled", word("storn|annulliert|cancell?ed|cancell?ation")],
  ["refund", word("(?:rück)?erstatt|gutschrift|refund")],
  ["return", word("retour|rücksend|rückgabe|return(?!\\p{L})|returned")],
  [
    "shipping",
    word(
      "wird (?:heute|morgen|bald|am|voraussichtlich)|kommt (?:heute|morgen|bald|am)|zustellung (?:heute|morgen|am)|out for delivery|arriving|will be delivered|in zustellung",
    ),
  ],
  [
    "delivered",
    word("zugestellt|geliefert|ausgeliefert|angekommen|abgeliefert|delivered|has arrived|zustellung erfolgt"),
  ],
  [
    "shipping",
    word(
      "versand|versendet|verschickt|abgeschickt|unterwegs|auf dem weg|sendung|paket|shipped|shipping|dispatched|on (?:its|the) way|tracking",
    ),
  ],
  ["invoice", word("rechnung|invoice|receipt|kaufbeleg")],
  [
    "order",
    word(
      "bestell(?:ung|bestätigung|eingang)|bestellt|auftrag|(?:dank|danke) für (?:deinen|ihren) (?:ein)?kauf|order|purchase",
    ),
  ],
];
const THANKS =
  /(?:dank|danke)\p{L}* für (?:deine|ihre|die) bestellung|haben (?:deine|ihre) bestellung (?:erhalten|bekommen)|thank you for your (?:order|purchase)|received your order/iu;

/** Decided by the subject. Only a thank-you for an order also counts in the first lines. */
export function kindOf(subject: string, lines: string[]): Exclude<MailKind, "confirmation"> | null {
  if (NOISE.test(subject)) return null;
  const rule = RULES.find(([, test]) => test.test(subject));
  if (rule) return rule[0] as Exclude<MailKind, "confirmation">;
  return lines.slice(0, 12).some((l) => THANKS.test(l)) ? "order" : null;
}

/** What people paste into the filter of their mailbox, so only these mails are passed on. Gmail reads it as "one of these". */
export const FILTER_WORDS = [
  "Bestellung",
  "Bestellbestätigung",
  "Auftragsbestätigung",
  "Versandbestätigung",
  "versandt",
  "unterwegs",
  "zugestellt",
  "geliefert",
  "Rechnung",
  "Rücksendung",
  "Retoure",
  "Erstattung",
  "Stornierung",
  "order",
  "shipped",
  "delivered",
  "invoice",
  "refund",
];
export const GMAIL_FILTER = `subject:(${FILTER_WORDS.join(" OR ")})`;
