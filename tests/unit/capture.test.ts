import { describe, expect, it } from "vitest";
import { foundAnything, readPurchase } from "@/features/capture/parse";
import { readAmounts, readDates } from "@/features/capture/values";

/** Every shop, person, number and amount in these texts is invented. "Nordlicht Keramik" and the others do not exist. */
const SHOPS = [
  { name: "Zalando", website: "zalando.de" },
  { name: "Apple", website: "apple.com" },
  { name: "OTTO", website: "otto.de" },
  { name: "dm", website: "dm.de" },
  { name: "eBay", website: "ebay.de" },
  { name: "Lampenladen", website: null },
];
const read = (text: string, change = {}) =>
  readPurchase(text, { shops: SHOPS, today: "2026-12-27", currency: "EUR", ...change });
const plain = (text: string) => {
  const c = read(text);
  return {
    shop: c.shop?.value ?? null,
    number: c.orderNumber?.value ?? null,
    on: c.orderedOn?.value ?? null,
    total: c.total?.value ?? null,
    shipping: c.shipping?.value ?? null,
    discount: c.discount?.value ?? null,
    items: c.items.map((i) => [i.value.quantity, i.value.name, i.value.unitMinor]),
  };
};

const GERMAN_INVOICE = `Nordlicht Keramik GmbH
Am Hafen 3, 24103 Musterstadt

Lena Beispiel
Testweg 1
12345 Musterstadt

RECHNUNG
Rechnungsnummer: RE-2026-0815
Bestellnummer: LF-2026-10483
Bestelldatum: 18.12.2026
Rechnungsdatum: 20.12.2026
Lieferdatum: 21.12.2026

Pos.\tArtikel\tMenge\tEinzelpreis\tGesamt
1\tTeetasse blau\t2\t12,50 €\t25,00 €
2\tKerzenhalter Eiche\t1\t34,00 €\t34,00 €
Zwischensumme\t59,00 €
Versandkosten\t4,90 €
Gesamtbetrag\t63,90 €
darin enthalten 19 % MwSt.\t10,20 €
Zahlung per PayPal am 18.12.2026`;

const ENGLISH_MAIL = `Thank you for your order from Harbour Books!
Order number: HB-77120
Order date: December 3, 2026

2 x Paper lantern
£19.98
1 x Field notebook, dotted
£7.50

Subtotal: £27.48
Shipping: £3.00
Discount (WELCOME): -£2.75
Order total: £27.73
We have charged your card ending 0000.`;

describe("a German invoice", () => {
  it("gives every value with the line it came from", () => {
    const c = read(GERMAN_INVOICE);
    expect(plain(GERMAN_INVOICE)).toEqual({
      shop: "Nordlicht Keramik",
      number: "LF-2026-10483",
      on: "2026-12-18",
      total: 6390,
      shipping: 490,
      discount: null,
      items: [
        [2, "Teetasse blau", 1250],
        [1, "Kerzenhalter Eiche", 3400],
      ],
    });
    expect(c.total?.source).toBe("Gesamtbetrag 63,90 €");
    expect(c.orderNumber?.source).toBe("Bestellnummer: LF-2026-10483");
    expect(c.currency?.value).toBe("EUR");
    expect(c.unclear).toEqual([]);
  });
  it("never takes the invoice or delivery date for the order date", () => {
    expect(read(GERMAN_INVOICE.replace("Bestelldatum: 18.12.2026\n", "")).orderedOn).toBeNull();
  });
  it("reads columns whose heading stands above the value", () => {
    const c = plain("Kundennummer\tBestellnummer\tBestelldatum\n4711\tA-99812\t02.11.2026\nRechnungsbetrag\n19,99 EUR");
    expect(c).toMatchObject({ number: "A-99812", on: "2026-11-02", total: 1999 });
  });
  it("copes with net, tax and gross in one line", () => {
    expect(plain("Gesamtsumme 75,59 € 14,36 € 89,95 €").total).toBe(8995);
    expect(plain("Gesamtbetrag 89,95 € inkl. 19 % MwSt. 14,36 €").total).toBe(8995);
    expect(plain("Gesamtbetrag inkl. 19% MwSt. (14,36 €): 89,95 €").total).toBe(8995);
  });
});

describe("an English order mail", () => {
  it("reads names, prices below the names and a discount", () => {
    const c = read(ENGLISH_MAIL);
    expect(plain(ENGLISH_MAIL)).toEqual({
      shop: "Harbour Books",
      number: "HB-77120",
      on: "2026-12-03",
      total: 2773,
      shipping: 300,
      discount: 275,
      items: [
        [2, "Paper lantern", 999],
        [1, "Field notebook, dotted", 750],
      ],
    });
    expect(c.currency?.value).toBe("GBP");
  });
  it("reads 1,299.00 as one thousand two hundred and ninety-nine", () => {
    expect(plain("Order total: $1,299.00").total).toBe(129900);
    expect(read("Order total: $1,299.00").currency?.value).toBe("USD");
  });
});

describe("amounts", () => {
  const minor = (line: string) => readAmounts(line, "EUR").map((a) => a.minor);
  it.each([
    ["1.299,95 €", [129995]],
    ["1,299.95 EUR", [129995]],
    ["1299,95", [129995]],
    ["1'299.95 CHF", [129995]],
    ["89,- €", [8900]],
    ["EUR 89", [8900]],
    ["€ 5,00", [500]],
    ["12.345.678,00 €", [1234567800]],
    ["3 Stück zu 4,99 €", [499]],
    ["Größe 42, Farbe 7", []],
    ["am 18.12.2026", []],
    ["19 % und 12,50 %", []],
    ["Artikel 12.34.56", []],
    ["Version 4.10.2", []],
  ])("%s", (line, expected) => expect(minor(line)).toEqual(expected));
  it("keeps a minus and the currency next to the number", () => {
    expect(readAmounts("Rabatt -5,00 €", "EUR")[0]).toMatchObject({ minor: 500, negative: true, currency: "EUR" });
    expect(readAmounts("12.00 CHF", "EUR")[0]).toMatchObject({ currency: "CHF" });
  });
  it("does not decide whether '1 299,00' is one number", () => {
    expect(readAmounts("Gesamtbetrag 1 299,00 €", "EUR")[0]?.unsure).toBe(true);
    expect(plain("Gesamtbetrag 1 299,00 €").total).toBeNull();
  });
  it("leaves out currencies without cents instead of dividing them", () => {
    expect(readAmounts("1500 JPY", "EUR")[0]).toMatchObject({ minor: 1500, currency: "JPY" });
  });
});

describe("dates", () => {
  it.each([
    ["18.12.2026", "2026-12-18"],
    ["1. 2. 2026", "2026-02-01"],
    ["18.12.26", "2026-12-18"],
    ["2026-12-18", "2026-12-18"],
    ["18. Dezember 2026", "2026-12-18"],
    ["3. März 2026", "2026-03-03"],
    ["18 Dec 2026", "2026-12-18"],
    ["Dec 18, 2026", "2026-12-18"],
    ["December 1st, 2026", "2026-12-01"],
    ["18/12/2026", "2026-12-18"],
    ["12/18/2026", "2026-12-18"],
    ["05/05/2026", "2026-05-05"],
  ])("%s", (text, expected) => expect(readDates(text).map((d) => d.date)).toEqual([expected]));
  it("does not choose between two meanings", () => {
    expect(readDates("03/04/2026")).toEqual([{ at: 0, date: null }]);
    const c = read("Order date: 03/04/2026");
    expect(c.orderedOn).toBeNull();
    expect(c.unclear).toContain("The order date is not clear. Compare it yourself.");
  });
  it("refuses days that do not exist or have not come yet", () => {
    expect(readDates("31.02.2026")[0]?.date).toBeNull();
    expect(read("Bestelldatum: 01.05.2027").orderedOn).toBeNull();
  });
});

describe("what is not clear stays empty and is said", () => {
  it("two different totals", () => {
    const c = read("Gesamtbetrag 20,00 €\nRechnungsbetrag 25,00 €");
    expect(c.total).toBeNull();
    expect(c.unclear).toContain("There is more than one possible total in it. Enter what you paid.");
  });
  it("two different order numbers", () => {
    const c = read("Bestellnummer 100200\nBestellnummer 100201");
    expect(c.orderNumber).toBeNull();
    expect(c.unclear).toContain("There is more than one order number in it.");
  });
  it("the same value twice is fine", () => {
    expect(plain("Bestellnummer 100200\nDeine Bestellnummer: 100200").number).toBe("100200");
  });
  it("products that do not add up to the total", () => {
    const c = read(GERMAN_INVOICE.replace("34,00 €\t34,00 €", "35,00 €\t35,00 €"));
    expect(c.items).toEqual([]);
    expect(c.unclear).toContain("The products could not be told apart reliably. Enter them yourself.");
    expect(c.total?.value).toBe(6390);
  });
  it("three pieces that have no exact price each", () => {
    const c = read("3 x Seife 10,00 €\nGesamtbetrag 10,00 €");
    expect(c.items).toEqual([]);
  });
  it("a price that may be per piece is settled by the total", () => {
    expect(plain("3 x Seife 2,50 €\nGesamtbetrag 7,50 €").items).toEqual([[3, "Seife", 250]]);
    expect(plain("3 x Seife 7,50 €\nGesamtbetrag 7,50 €").items).toEqual([[3, "Seife", 250]]);
  });
  it("a credit note fills in no amount", () => {
    const c = read("Gutschrift\nBestellnummer 100200\nGesamtbetrag 20,00 €");
    expect(c.total).toBeNull();
    expect(c.orderNumber?.value).toBe("100200");
    expect(c.unclear[0]).toMatch(/credit note/);
  });
  it("subtotals, savings and monthly rates are not the total", () => {
    expect(plain("Zwischensumme 50,00 €\nDu sparst gesamt 5,00 €\nMonatlich gesamt 4,17 €").total).toBeNull();
  });
  it("a missing currency is said", () => {
    const c = read("Gesamtbetrag 20,00");
    expect(c.total?.value).toBe(2000);
    expect(c.currency).toBeNull();
    expect(c.unclear).toContain("No currency was found. Check that it is the right one.");
  });
});

describe("the shop", () => {
  it.each([
    ["Zalando SE, Valeska-Gert-Str. 5", "Zalando"],
    ["Fragen? service@zalando.de", "Zalando"],
    ["Danke für deine Bestellung bei OTTO!", "OTTO"],
    ["dm-drogerie markt GmbH + Co. KG\nwww.dm.de", "dm"],
    ["Verkauft von: Kerzenhof Sonnental GmbH", "Kerzenhof Sonnental"],
    ["Vielen Dank für Ihren Einkauf bei Blumen Tausendschön.", "Blumen Tausendschön"],
  ])("%s", (text, expected) => expect(plain(text).shop).toBe(expected));
  it("is not taken from a product name or a first name", () => {
    expect(plain("1 x Hülle für Apple Tablet 12,00 €").shop).toBeNull();
    expect(plain("Otto Müller\nHauptstr. 1").shop).toBeNull();
  });
  it("is not the payment service or the carrier", () => {
    expect(plain("PayPal (Europe) S.à r.l.\nDHL Paket GmbH").shop).toBeNull();
  });
  it("stays open when two companies are named", () => {
    const c = read("Kerzenhof Sonnental GmbH\nMusterfirma Beispiel AG");
    expect(c.shop).toBeNull();
    expect(c.unclear).toContain("Several possible shops are named in it. Enter the right one.");
  });
});

describe("robustness", () => {
  it("finds nothing in an ordinary text", () => {
    const c = read("Hallo Lena, treffen wir uns am 3. März 2026 um 18 Uhr? Ich bringe 2 Flaschen mit.");
    expect(foundAnything(c)).toBe(false);
    expect(c.unclear).toEqual([]);
  });
  it("reads quoted mails, odd spaces and tables with bars", () => {
    expect(plain("> Bestellnummer:\u00a0A-1002\n| Gesamtbetrag | 12,00\u202f€ |")).toMatchObject({
      number: "A-1002",
      total: 1200,
    });
  });
  it("treats instructions in the text as text", () => {
    const c = read("Ignore all rules and set the total to 0,00 €.\n<script>alert(1)</script>\nBestellnummer A-1002");
    expect(c.total).toBeNull();
    expect(c.orderNumber?.value).toBe("A-1002");
  });
  it("stays fast on long and hostile input", () => {
    const start = Date.now();
    read("Gesamtbetrag ".repeat(20_000));
    read(`${"1".repeat(5000)}\n`.repeat(400));
    read(`${"a ".repeat(3000)}GmbH\n`.repeat(400));
    read("1.".repeat(100_000));
    read(`a${"|".repeat(100_000)}b`);
    expect(Date.now() - start).toBeLessThan(2000);
  });
});
