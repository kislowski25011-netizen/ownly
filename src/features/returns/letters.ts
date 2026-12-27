import type { IsoDate } from "@/lib/dates";
import { addDays, daysBetween } from "@/lib/dates";
import { formatMoney, type Minor } from "@/lib/money";
import type { Language } from "@/i18n/config";
import { lastWorkingDay } from "./calendar";

export type LetterKind = "withdrawal" | "refund" | "reminder" | "missing" | "defect" | "short";
export type Remedy = "repair" | "replacement";

/** Raw values only. Dates and amounts are written in the language of the letter, not of the page. */
export type LetterFacts = {
  products: { name: string; quantity: number }[];
  currency: string;
  orderNumber?: string | null;
  orderedOn?: IsoDate | null;
  deliveredOn?: IsoDate | null;
  declaredOn?: IsoDate | null;
  sentOn?: IsoDate | null;
  /** The day of the first letter about the money. */
  askedOn?: IsoDate | null;
  receivedOn?: IsoDate | null;
  expectedOn?: IsoDate | null;
  noticedOn?: IsoDate | null;
  replyBy?: IsoDate | null;
  expectedMinor?: Minor;
  receivedMinor?: Minor;
  parcel?: string | null;
  /** Written by the carrier, so it stays as it is. */
  lastStatus?: string | null;
  defect?: string | null;
  remedy?: Remedy;
  photos?: boolean;
  name?: string | null;
  address?: string | null;
  /** Only when the withdrawal was declared in time, see quotesTheLaw. */
  law?: boolean;
};

const REMEDY: Record<Language, Record<Remedy, string>> = {
  de: { repair: "die Reparatur", replacement: "die Lieferung eines mangelfreien Ersatzes" },
  en: { repair: "a repair", replacement: "a replacement without the defect" },
};
const LAW: Record<Language, string> = {
  de: "Nach § 357 BGB ist der Kaufpreis nach einem Widerruf spätestens nach 14 Tagen zurückzuzahlen.",
  en: "Under section 357 of the German Civil Code, the price has to be repaid within 14 days of a withdrawal.",
};

/** {gap} is filled. Everything in [[ ]] is left out when a gap in it is empty. Shops are addressed with "Sie". */
const LETTERS: Record<LetterKind, Record<Language, { subject: string; body: string }>> = {
  withdrawal: {
    de: {
      subject: "Widerruf[[ der Bestellung {orderNumber}]]",
      body: `Guten Tag,

hiermit widerrufe ich den von mir abgeschlossenen Vertrag über den Kauf der folgenden Waren:

{products}

[[Bestellnummer: {orderNumber}]]
[[Bestellt am: {orderedOn}]]
[[Erhalten am: {deliveredOn}]]
[[Name: {name}]]
[[Anschrift: {address}]]

Bitte bestätigen Sie mir den Eingang dieses Widerrufs und teilen Sie mir mit, wie ich die Ware zurücksenden soll.

Mit freundlichen Grüßen
[[{name}]]`,
    },
    en: {
      subject: "Withdrawal from contract[[, order {orderNumber}]]",
      body: `Hello,

I hereby give notice that I withdraw from my contract of sale of the following goods:

{products}

[[Order number: {orderNumber}]]
[[Ordered on: {orderedOn}]]
[[Received on: {deliveredOn}]]
[[Name: {name}]]
[[Address: {address}]]

Please confirm that you have received this withdrawal and let me know how to send the goods back.

Kind regards
[[{name}]]`,
    },
  },
  refund: {
    de: {
      subject: "Offene Erstattung[[ zur Bestellung {orderNumber}]]",
      body: `Guten Tag,

ich habe folgende Artikel[[ aus der Bestellung {orderNumber}]][[ am {sentOn}]] an Sie zurückgeschickt:

{products}

[[Den Widerruf habe ich am {declaredOn} erklärt.]]
[[Sendungsnummer: {parcel}]]

Die Erstattung über {missing} ist bei mir noch nicht eingegangen. Bitte teilen Sie mir mit, wann ich mit der Zahlung rechnen kann.

Vielen Dank und freundliche Grüße
[[{name}]]`,
    },
    en: {
      subject: "Open refund[[, order {orderNumber}]]",
      body: `Hello,

I sent the following items[[ from order {orderNumber}]] back to you[[ on {sentOn}]]:

{products}

[[I declared my withdrawal on {declaredOn}.]]
[[Tracking number: {parcel}]]

I have not received the refund of {missing} yet. Please let me know when I can expect it.

Thank you and kind regards
[[{name}]]`,
    },
  },
  reminder: {
    de: {
      subject: "Zweite Nachfrage: offene Erstattung[[ zur Bestellung {orderNumber}]]",
      body: `Guten Tag,

am {askedOn} habe ich Sie nach der Erstattung für diese Rücksendung gefragt:

{products}

[[Zurückgeschickt am: {sentOn}]]
[[Sendungsnummer: {parcel}]]
Offener Betrag: {missing}

Bis heute ist keine Zahlung bei mir eingegangen.[[ {law}]]

Bitte überweisen Sie den Betrag bis zum {replyBy} oder nennen Sie mir bis dahin den Grund für die Verzögerung.

Mit freundlichen Grüßen
[[{name}]]`,
    },
    en: {
      subject: "Second request: open refund[[, order {orderNumber}]]",
      body: `Hello,

on {askedOn} I asked you about the refund for this return:

{products}

[[Sent back on: {sentOn}]]
[[Tracking number: {parcel}]]
Open amount: {missing}

I have not received any payment so far.[[ {law}]]

Please pay the amount by {replyBy}, or tell me the reason for the delay by then.

Kind regards
[[{name}]]`,
    },
  },
  missing: {
    de: {
      subject: "Bestellung[[ {orderNumber}]] nicht angekommen",
      body: `Guten Tag,

meine Bestellung[[ vom {orderedOn}]] ist bis heute nicht bei mir angekommen:

{products}

[[Bestellnummer: {orderNumber}]]
[[Angekündigte Lieferung: {expectedOn}]]
[[Sendungsnummer: {parcel}]]
[[Letzter Status laut Paketdienst: {lastStatus}]]

Bitte klären Sie mit dem Paketdienst, wo die Sendung ist, und liefern Sie die Ware bis zum {replyBy}. Falls das nicht möglich ist, teilen Sie mir bitte bis dahin mit, wie es weitergeht.

Mit freundlichen Grüßen
[[{name}]]`,
    },
    en: {
      subject: "Order[[ {orderNumber}]] has not arrived",
      body: `Hello,

my order[[ of {orderedOn}]] has not arrived yet:

{products}

[[Order number: {orderNumber}]]
[[Announced delivery: {expectedOn}]]
[[Tracking number: {parcel}]]
[[Last status from the carrier: {lastStatus}]]

Please find out from the carrier where the parcel is and deliver the goods by {replyBy}. If that is not possible, please let me know by then how you will proceed.

Kind regards
[[{name}]]`,
    },
  },
  defect: {
    de: {
      subject: "Mangel an {product}[[, Bestellung {orderNumber}]]",
      body: `Guten Tag,

ich habe bei Ihnen folgendes Produkt gekauft[[ und am {deliveredOn} erhalten]]:

{product}
[[Bestellnummer: {orderNumber}]]

[[Seit dem {noticedOn} besteht folgender Mangel: {defect}]]
[[Es besteht folgender Mangel: {undatedDefect}]]

Im Rahmen der gesetzlichen Gewährleistung bitte ich Sie um {remedy}. Bitte teilen Sie mir bis zum {replyBy} mit, wie die Abwicklung erfolgt und wie ich Ihnen das Produkt zukommen lassen kann.

[[{photos}]]

Mit freundlichen Grüßen
[[{name}]]`,
    },
    en: {
      subject: "Defect in {product}[[, order {orderNumber}]]",
      body: `Hello,

I bought the following product from you[[ and received it on {deliveredOn}]]:

{product}
[[Order number: {orderNumber}]]

[[Since {noticedOn} it has had the following defect: {defect}]]
[[It has the following defect: {undatedDefect}]]

Under my statutory rights as a buyer, I ask you for {remedy}. Please let me know by {replyBy} how this will be handled and how I can get the product to you.

[[{photos}]]

Kind regards
[[{name}]]`,
    },
  },
  short: {
    de: {
      subject: "Erstattung[[ zur Bestellung {orderNumber}]] unvollständig",
      body: `Guten Tag,

für meine Rücksendung[[ vom {sentOn}]] habe ich[[ am {receivedOn}]] eine Erstattung über {received} erhalten:

{products}

Erwartet habe ich {expected}. Es fehlen {missing}.

Bitte erstatten Sie mir den fehlenden Betrag oder teilen Sie mir bis zum {replyBy} mit, wie sich der Abzug zusammensetzt.

Mit freundlichen Grüßen
[[{name}]]`,
    },
    en: {
      subject: "Refund[[ for order {orderNumber}]] is incomplete",
      body: `Hello,

I received a refund of {received}[[ on {receivedOn}]] for my return[[ of {sentOn}]]:

{products}

I expected {expected}. {missing} is missing.

Please refund the missing amount, or let me know by {replyBy} how the deduction was calculated.

Kind regards
[[{name}]]`,
    },
  },
};

const GAPS = /\{(\w+)\}/g;
/** Fills in one pass, so brackets in a product name stay plain text. */
function fill(template: string, values: Record<string, string>) {
  const text = (part: string) => part.replace(GAPS, (_, name: string) => values[name] ?? "");
  return template
    .split("\n")
    .flatMap((line) => {
      const result = line.replace(/\[\[(.+?)\]\]|\{(\w+)\}/g, (_, block: string | undefined, gap: string) => {
        if (block === undefined) return values[gap] ?? "";
        return [...block.matchAll(GAPS)].every((m) => values[m[1]!]) ? text(block) : "";
      });
      // A line that was only an optional part disappears with it.
      return result === "" && line !== "" ? [] : [result.trimEnd()];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
/** What the person typed must not break the lines of the letter. */
const line = (value: string | null | undefined) => (value ?? "").replace(/\s+/g, " ").trim();

export function writeLetter(kind: LetterKind, language: Language, f: LetterFacts) {
  const locale = language === "de" ? "de-DE" : "en-GB";
  const day = (date: IsoDate | null | undefined) =>
    date
      ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
          new Date(`${date}T00:00:00Z`),
        )
      : "";
  const money = (minor: Minor) => formatMoney(minor, f.currency, locale);
  const expected = f.expectedMinor ?? 0;
  const received = f.receivedMinor ?? 0;
  const values: Record<string, string> = {
    products: f.products.map((p) => `- ${p.quantity} x ${line(p.name)}`).join("\n"),
    product: line(f.products[0]?.name),
    orderNumber: line(f.orderNumber),
    orderedOn: day(f.orderedOn),
    deliveredOn: day(f.deliveredOn),
    declaredOn: day(f.declaredOn),
    sentOn: day(f.sentOn),
    askedOn: day(f.askedOn),
    receivedOn: day(f.receivedOn),
    expectedOn: day(f.expectedOn),
    noticedOn: day(f.noticedOn),
    replyBy: day(f.replyBy),
    expected: money(expected),
    received: money(received),
    missing: money(Math.max(0, expected - received)),
    parcel: line(f.parcel),
    lastStatus: line(f.lastStatus),
    defect: line(f.defect),
    undatedDefect: f.noticedOn ? "" : line(f.defect),
    remedy: REMEDY[language][f.remedy ?? "repair"],
    photos: f.photos
      ? language === "de"
        ? "Fotos des Mangels liegen bei."
        : "Photos of the defect are attached."
      : "",
    name: line(f.name),
    address: line(f.address),
    law: f.law ? LAW[language] : "",
  };
  const { subject, body } = LETTERS[kind][language];
  return { subject: line(fill(subject, values)).slice(0, 200), body: fill(body, values) };
}

/** Says honestly who sent it, because the shop sees our address and not the one of the person. */
export const signature = (language: Language, name: string, email: string) =>
  language === "de"
    ? `\n\n--\nGesendet über OWNLY AI für ${line(name)}. Antworten bitte an ${email}`
    : `\n\n--\nSent through OWNLY AI for ${line(name)}. Please answer to ${email}`;

/** Opens the person's own mail program. Nothing is sent. Without a known address the field stays empty. */
export const mailLink = (letter: { subject: string; body: string }, to = "") =>
  `mailto:${encodeURIComponent(to.trim()).replace("%40", "@")}?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body.replace(/\n/g, "\r\n"))}`;

/** A suggestion to answer by, not a legal period: two weeks, on a working day. */
export const suggestedReplyBy = (today: IsoDate, country: string) => lastWorkingDay(addDays(today, 14), country);

/** The law is only quoted where it fits: Germany, withdrawn in time, and the 14 days are over on both counts. */
export const quotesTheLaw = (o: {
  country: string;
  declaredOn: IsoDate | null;
  sentOn: IsoDate | null;
  withdrawalUntil: IsoDate | null;
  today: IsoDate;
}) =>
  o.country === "DE" &&
  o.declaredOn !== null &&
  o.sentOn !== null &&
  o.withdrawalUntil !== null &&
  o.declaredOn <= o.withdrawalUntil &&
  daysBetween(o.declaredOn, o.today) > 14 &&
  daysBetween(o.sentOn, o.today) > 14;

/** The one letter that fits where the money stands. Null: nothing to write about yet. */
export function refundLetter(record: {
  status: string;
  askedOn: IsoDate | null;
  refund: { expectedMinor: Minor; receivedMinor: Minor } | null;
}): "refund" | "reminder" | "short" | null {
  if (!["shipped", "received", "refund_pending", "refunded"].includes(record.status) || !record.refund) return null;
  const { expectedMinor, receivedMinor } = record.refund;
  if (receivedMinor > 0) return receivedMinor < expectedMinor ? "short" : null;
  if (record.status === "refunded") return null;
  return record.askedOn ? "reminder" : "refund";
}
