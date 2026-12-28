const MAX_LINES = 600;

/** Clean lines. Tabs stay, because they mark the columns of a table. */
export function toLines(text: string): string[] {
  return text
    .normalize("NFC")
    .split(/\r\n|\r|\n/)
    .map((line) =>
      line
        // Before everything else: some of the patterns below get slow on endless lines.
        .slice(0, 2000)
        .replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff\u00ad]/g, "")
        .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ")
        .replace(/ *\t[ \t]*| {3,}/g, "\t")
        .replace(/ {2,}/g, " ")
        // Quoted mails and Markdown tables.
        .replace(/^[>\s|*]+|[\s|*]+$/g, "")
        .slice(0, 300),
    )
    .filter(Boolean)
    .slice(0, MAX_LINES);
}
export const cells = (line: string) =>
  line
    .split("\t")
    .map((c) => c.trim())
    .filter(Boolean);

const word = (source: string) => new RegExp(`(?<![\\p{L}])(?:${source})`, "iu");

/** The words that German and English invoices and order mails use in front of a value. */
export const LABELS = {
  // In this order: a number that is called an order number wins over one that only follows the word "order".
  orderNumber: [
    word("bestell(?:ungs)?[- ]?(?:nummer|nr\\.?|no\\.?)(?!\\p{L})|order[- ]?(?:number|no\\.?|nr\\.?|id)(?!\\p{L})"),
    word("auftrags?[- ]?(?:nummer|nr\\.?)(?!\\p{L})"),
    word("(?:bestellung|order)\\s*(?:#|nr\\.?|no\\.?)"),
  ],
  orderDate: word(
    "bestelldatum|bestellt am|bestellung vom|auftragsdatum|datum der bestellung|bestellung aufgegeben am|order date|date of order|ordered on|order placed(?: on)?|placed on",
  ),
  total: word(
    "rechnungsbetrag|gesamtbetrag|gesamtsumme|endbetrag|endsumme|bestellsumme|bestellwert gesamt|zahlbetrag|zu zahlen(?:der betrag)?|summe gesamt|gesamt \\(?(?:brutto|inkl)|grand total|order total|total amount|total paid|amount paid|amount due|total to pay|invoice total|total \\(?(?:incl|inc)",
  ),
  weakTotal: /^(?:gesamt|summe|total|gesamtpreis|insgesamt)(?!\p{L})/iu,
  notTotal:
    /zwischensumme|sub-?total|netto|\bnet\b|ohne (?:mwst|ust|versand)|exkl|excl|warenwert|statt|instead of|ersparnis|gespart|saved|you save|erstattet|refunded|raten|monatlich|per month/iu,
  shipping: word(
    "versand(?:kosten)?(?!\\p{L})|versand ?& ?verpackung|lieferkosten|porto|shipping|delivery (?:fee|cost|charge)s?|postage",
  ),
  returnFee: word("(?:rücksende|retouren|rückgabe)(?:gebühr|kosten)|return (?:fee|cost)s?"),
  notShipping:
    /versand(?:art|datum|adresse|dienst| am| an| mit| per| nach)|shipping (?:address|date|method|to)|ohne versand|excl/iu,
  free: /kostenlos|kostenfrei|gratis|free/iu,
  discount: word("rabatt|gutschein|nachlass|aktionsvorteil|discount|voucher|coupon|promo(?:tion)?(?: code)?"),
  notDiscount: /zwischensumme|sub-?total|nächste|next (?:order|purchase)|ab einem|over|mindestbestellwert/iu,
  creditNote:
    /^(?:gutschrift|stornorechnung|rechnungskorrektur|rücksendequittung|retourenbeleg|credit note|refund (?:confirmation|invoice))(?!\p{L})/iu,
};

/** Lines that name an amount and are no product. */
export const NOT_A_PRODUCT =
  /(?:^|[^\p{L}])(?:summe|gesamt\p{L}*|zwischensumme|seiten(?:total|summe)|übertrag|zu erstattend\p{L}*|(?:sub-?)?total|mwst|ust|umsatzsteuer|mehrwertsteuer|vat|tax|netto|brutto|versand\p{L}*|liefer(?:kosten|ung)|porto|shipping|delivery|postage|rabatt|gutschein\p{L}*|nachlass|discount|voucher|coupon|promo\p{L}*|rechnungsbetrag|endbetrag|zahlbetrag|bezahlt|paid|payment|zahlung\p{L}*|paypal|klarna|visa|mastercard|kreditkarte|credit card|lastschrift|iban|warenwert|saldo|balance|restbetrag|gebühr|fee|refund\p{L}*|erstattung)(?!\p{L})/iu;
