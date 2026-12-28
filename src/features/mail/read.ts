import { cells, toLines } from "@/features/capture/lines";
import { listItems } from "@/features/capture/items";
import { foundAnything, readCredit, readPurchase, type Capture } from "@/features/capture/parse";
import type { KnownShop } from "@/features/capture/shop";
import { readAmounts, readDates } from "@/features/capture/values";
import { CARRIERS, normalizeTrackingNumber, suggestCarrier, type CarrierId } from "@/features/tracking/carriers";
import { addDays, type IsoDate } from "@/lib/dates";
import { htmlToText, picturesInMail } from "./content";
import { isGoogleConfirmation, NO_DETAILS, type MailDetails } from "./find";
import { kindOf, type MailKind } from "./kinds";
import { productPictures } from "./pictures";

export type IncomingMail = {
  from: string;
  subject: string;
  plain: string;
  html: string;
  /** The day the mail was sent, if its header can be believed. */
  sentOn: IsoDate | null;
  /** The text of each PDF that came with it. */
  files?: string[];
};
/** `file` is the place of the PDF that belongs to it, the invoice or the credit note. */
export type MailFind = { kind: MailKind; sender: string | null; details: MailDetails; file: number | null };
type Context = { shops: KnownShop[]; today: IsoDate; currency: string };

const FORWARDED = /^\s*(?:(?:fwd?|wg|aw|re|tr)\s*:\s*)+/i;
const ADDRESS = /[a-z0-9._%+-]{1,64}@([a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,5})/i;
const addressIn = (text: string) => ADDRESS.exec(text.slice(0, 500))?.[0].toLowerCase() ?? null;
const FROM_LINE = /^(?:von|from|absender)\s*:/i;
/** The line that mail programs put above a mail that is passed on. */
const FORWARD_LINE =
  /^[\s>*_-]*(?:forwarded message|begin forwarded message|original message|(?:anfang der )?weitergeleitete[n]? (?:nachricht|e-?mail)|ursprüngliche nachricht)\b/iu;
/** Mailboxes of people. A shop does not write from there, so such a mail was passed on by hand. */
const PERSONAL =
  /@(?:gmail|googlemail|gmx|web|outlook|hotmail|live|msn|icloud|me|mac|yahoo|aol|t-online|freenet|posteo|mailbox|proton|protonmail)\.(?:[a-z]{2,3}|co\.uk)$/;
const DATE_LINE = /^(?:datum|date|gesendet|sent)\s*:/i;

/** A mail passed on by hand comes from the person. Who wrote it first stands in the lines above the old text. */
function origin(mail: IncomingMail, lines: string[], today: IsoDate) {
  const head = lines.slice(0, 40);
  const writer = addressIn(mail.from);
  const byHand =
    FORWARDED.test(mail.subject) || PERSONAL.test(writer ?? "") || head.some((line) => FORWARD_LINE.test(line));
  if (!byHand) return { sender: writer, sentOn: mail.sentOn };
  // Passed on twice, the first of these lines is the person again. The shop stands further down, with its own date.
  const at = head.findIndex((l) => FROM_LINE.test(l) && !PERSONAL.test(addressIn(l) ?? ""));
  const from = head[at];
  const date = (from ? head.slice(at) : head).find((l) => DATE_LINE.test(l));
  const on = date ? (readDates(date)[0]?.date ?? null) : null;
  // Without that line the sender would be the person, and their address is not ours to note.
  return { sender: from ? addressIn(from) : null, sentOn: on && on <= today ? on : null };
}

const stemOf = (host: string) => host.split(".").at(-2) ?? host;
/** The shop whose address the sender has. Mails often come from a part of it, such as "info.shop.de". */
function shopOf(sender: string | null, shops: KnownShop[]): string | null {
  const host = sender?.split("@")[1];
  if (!host) return null;
  return (
    shops.find(({ website }) => {
      const own = website?.split("/")[0]?.replace(/^www\./, "");
      return (
        own && (host === own || host.endsWith(`.${own}`) || (stemOf(own).length > 3 && stemOf(host) === stemOf(own)))
      );
    })?.name ?? null
  );
}

const TRACKING =
  /(?:sendungs(?:verfolgungs)?|tracking|paket|shipment)[- ]?(?:nummer|nr\.?|number|no\.?|id|code)(?!\p{L})[\s:#.]*/iu;
/** The number behind its label. Two different ones are two parcels, and then the person decides. */
function trackingIn(lines: string[]): string | null {
  const numbers = new Set<string>();
  lines.forEach((line, i) => {
    const match = TRACKING.exec(line);
    if (!match) return;
    const own = cells(line.slice(match.index + match[0].length))[0];
    const value = /^[A-Z0-9][A-Z0-9 -]{6,38}[A-Z0-9]/i.exec(own ?? lines[i + 1] ?? "")?.[0];
    // A number ends where the next word begins.
    const number = normalizeTrackingNumber(
      /^(?:[A-Z]{0,4}[ -]?)?\d[A-Z0-9 -]*\d[A-Z]{0,2}(?![A-Z])/i.exec(value ?? "")?.[0] ?? "",
    );
    if ((number.match(/\d/g)?.length ?? 0) >= 8 && number.length <= 40) numbers.add(number);
  });
  return numbers.size === 1 ? [...numbers][0]! : null;
}

function carrierIn(lines: string[], number: string | null): CarrierId | null {
  const sure = number ? suggestCarrier(number) : null;
  if (sure) return sure;
  const text = lines.join("\n");
  const named = (["dhl", "hermes", "dpd", "gls", "ups", "fedex"] as const).filter((id) =>
    new RegExp(`(?<![\\p{L}\\d])${CARRIERS[id].name}(?![\\p{L}\\d])`, id === "hermes" ? "u" : "iu").test(text),
  );
  return named.length === 1 ? named[0]! : null;
}

/** The one amount in lines that speak of money going back. */
function refundIn(lines: string[], currency: string) {
  const all = lines
    .filter((l) => /erstatt|gutschrift|refund/iu.test(l))
    .map((l) => readAmounts(l, currency))
    .filter((a) => a.length === 1 && !a[0]!.unsure)
    .map((a) => a[0]!);
  return new Set(all.map((a) => a.minor)).size === 1 ? all[0]! : null;
}

/** An order number in the subject needs no label, because nothing else of that length stands there. */
const numberInSubject = (subject: string) =>
  /(?:bestellung|bestellnummer|auftrag|order|purchase)\s*(?:nr\.?|no\.?|nummer|number)?\s*[:#(]*\s*([A-Z0-9][A-Z0-9-]{4,38})/iu
    .exec(subject)?.[1]
    ?.replace(/-+$/, "");
const digits = (text: string) => text.match(/\d/g)?.length ?? 0;

function confirmation(mail: IncomingMail): MailFind | null {
  if (addressIn(mail.from) !== "forwarding-noreply@google.com") return null;
  const text = `${mail.subject}\n${mail.plain || htmlToText(mail.html)}`.slice(0, 20_000);
  const confirmUrl = (text.match(/https:\/\/mail(?:-settings)?\.google\.com\/[^\s<>"')\]]{1,900}/g) ?? [])
    // Every such mail has a second link, which takes the request back.
    .find((url) => isGoogleConfirmation(url) && !/\/mail\/uf-/.test(url));
  const confirmCode = /\(#(\d{6,12})\)|(?:code|bestätigungscode)\s*:?\s*(\d{6,12})/i.exec(text)?.slice(1).find(Boolean);
  if (!confirmUrl && !confirmCode) return null;
  return {
    kind: "confirmation",
    sender: "forwarding-noreply@google.com",
    file: null,
    details: { ...NO_DETAILS, confirmUrl: confirmUrl ?? null, confirmCode: confirmCode ?? null },
  };
}

const score = (c: Capture) =>
  [c.shop, c.orderNumber, c.orderedOn, c.total, c.shipping, c.discount].filter(Boolean).length +
  (c.items.length ? 2 : 0);

/** The invoice or credit note among the PDFs. Terms name neither an order number nor an amount. */
function paperIn(files: string[], orderNumber: string | null, context: Context) {
  for (const [file, text] of files.entries()) {
    const credit = readCredit(text, context);
    const capture = readPurchase(text, context);
    const number = capture.orderNumber?.value ?? null;
    // A paper about another order would put its amounts on this one.
    if (!number || (orderNumber && number !== orderNumber)) continue;
    if (credit || capture.total) return { file, credit, capture, number };
  }
  return null;
}

/** On its way back, as opposed to announced or arrived there. */
const SENT_BACK = /abgeholt|abgegeben|auf dem weg|unterwegs|picked up|dropped off|on (?:its|the) way/iu;

/**
 * Reads one mail with fixed rules, without AI. Null means it is none of our business: then nothing of it is stored.
 * The rule for the values is the one for invoices: one clear answer, or none.
 */
export function readMail(mail: IncomingMail, context: Context): MailFind | null {
  const { shops, today, currency } = context;
  const google = confirmation(mail);
  if (google) return google;

  const subject = mail.subject.replace(FORWARDED, "").replace(/\s+/g, " ").slice(0, 300);
  const texts = [mail.plain, htmlToText(mail.html)].map((t) => t.slice(0, 400_000)).filter((t) => t.trim());
  const versions = texts.map((t) => ({ lines: toLines(t), capture: readPurchase(t, { shops, today, currency }) }));
  if (versions.length === 0) return null;
  const { lines, capture } = versions.reduce((a, b) => (score(b.capture) > score(a.capture) ? b : a));
  const named = kindOf(subject, lines);
  if (!named) return null;

  const { sender, sentOn } = origin(mail, lines, today);
  const recent = sentOn && sentOn <= addDays(today, 1) && sentOn >= addDays(today, -730) ? sentOn : null;
  const inSubject = numberInSubject(subject);
  const inMail = capture.orderNumber?.value ?? (inSubject && digits(inSubject) >= 5 ? inSubject : null);
  const paper = paperIn(mail.files ?? [], inMail, context);
  const orderNumber = inMail ?? paper?.number ?? null;
  const file = paper?.file ?? null;
  const shop = shopOf(sender, shops) ?? capture.shop?.value.slice(0, 80) ?? null;
  const base = { ...NO_DETAILS, shop, orderNumber };

  // A shop that sends a credit note has decided about the return, whatever its subject says.
  if (paper?.credit)
    return {
      kind: "refund",
      sender,
      file,
      details: {
        ...base,
        refund: paper.credit.amount,
        currency: paper.credit.currency,
        returned: paper.credit.items.slice(0, 40),
        day: recent,
      },
    };
  const kind = named;

  if (kind === "order" || kind === "invoice") {
    // Either the mail or its PDF says everything. Mixing the two could add up things that do not belong together.
    const best = paper && score(paper.capture) > score(capture) ? paper.capture : capture;
    if (!foundAnything(best) || (!orderNumber && !best.total)) return null;
    // An invoice can come weeks later, a confirmation comes at once.
    const items = best.items.slice(0, 40).map((i) => i.value);
    const mailDay = kind === "order" && !best.orderedOn ? recent : null;
    return {
      kind,
      sender,
      file,
      details: {
        ...base,
        orderedOn: best.orderedOn?.value ?? mailDay,
        orderedOnMailDay: mailDay !== null,
        currency: best.currency?.value ?? null,
        total: best.total?.value ?? null,
        shipping: best.shipping?.value ?? null,
        discount: best.discount?.value ?? null,
        items,
        pictures: productPictures(picturesInMail(mail.html), items),
        day: recent,
      },
    };
  }
  if (kind === "shipping" || kind === "delivered") {
    const trackingNumber = trackingIn(lines);
    if (!orderNumber && !trackingNumber) return null;
    const items = versions.map((v) => listItems(v.lines, currency)).reduce((a, b) => (b.length > a.length ? b : a));
    return {
      kind,
      sender,
      file,
      details: {
        ...base,
        trackingNumber,
        carrier: carrierIn(lines, trackingNumber),
        orderedOn: capture.orderedOn?.value ?? null,
        items,
        pictures: productPictures(picturesInMail(mail.html), items),
        itemsUnproven: true,
        day: recent,
      },
    };
  }
  if (!orderNumber) return null;
  const back = kind === "refund" ? refundIn(lines, currency) : null;
  return {
    kind,
    sender,
    file,
    details: {
      ...base,
      refund: back?.minor ?? null,
      currency: back?.currency ?? null,
      sentBackOn: kind === "return" && SENT_BACK.test(subject) ? recent : null,
      day: recent,
    },
  };
}
