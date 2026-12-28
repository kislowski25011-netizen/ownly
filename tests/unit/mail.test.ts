import { readPurchase } from "@/features/capture/parse";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mailSetup } from "@/features/mail/address";
import { bundleMails, changesFor, moneyBack, returnedPieces, stepOf, type MailOrder } from "@/features/mail/bundle";
import { htmlToText, picturesInMail } from "@/features/mail/content";
import { isComplete, isGoogleConfirmation, mailDetails } from "@/features/mail/find";
import { formFromMail } from "@/features/mail/form";
import { matchPictures } from "@/features/mail/pictures";
import { readPosted } from "@/features/mail/posted";
import { readMail, type IncomingMail, type MailFind } from "@/features/mail/read";
import { toInput } from "@/features/orders/form-state";
import { orderInput } from "@/features/orders/schema";

/** Every mail here is invented. The shops' names only show how a sender is recognised. */
const SHOPS = [
  { name: "Zalando", website: "zalando.de" },
  { name: "Amazon", website: "amazon.de" },
  { name: "dm", website: "dm.de" },
  { name: "Lampenladen", website: null },
];
const TODAY = "2026-12-28";
const read = (mail: Partial<IncomingMail>) =>
  readMail(
    { from: "Zalando <info@service-mail.zalando.de>", subject: "", plain: "", html: "", sentOn: TODAY, ...mail },
    { shops: SHOPS, today: TODAY, currency: "EUR" },
  );

let ids = 0;
const waiting = (find: MailFind) => ({ ...find, id: `m${++ids}`, createdAt: "", file: find.file !== null });
const bundled = (...finds: (MailFind | null)[]) => bundleMails(finds.map((f) => waiting(f!)));
const entry = (...finds: (MailFind | null)[]) => bundled(...finds)[0]!;

const ORDER = `Hallo Lena,
vielen Dank für deine Bestellung!
Bestellnummer: 10203040506070
1 x Wollmütze grau
24,95 €
Versandkosten 0,00 €
Gesamtsumme 24,95 €`;

describe("order mails", () => {
  it("become a complete order, dated by the mail when its text has no date", () => {
    const find = read({ subject: "Deine Bestellung ist eingegangen", plain: ORDER })!;
    expect(find.kind).toBe("order");
    expect(find.sender).toBe("info@service-mail.zalando.de");
    expect(find.details).toMatchObject({
      shop: "Zalando",
      orderNumber: "10203040506070",
      orderedOn: TODAY,
      orderedOnMailDay: true,
      currency: "EUR",
      total: 2495,
      items: [{ name: "Wollmütze grau", quantity: 1, unitMinor: 2495 }],
    });
    expect(isComplete(find.details)).toBe(true);
    const form = formFromMail(entry(find), { categories: [], currency: "EUR", today: TODAY });
    const input = orderInput.safeParse(toInput(form, { askBusiness: false }));
    expect(input.success && input.data).toMatchObject({
      status: "ordered",
      totalMinor: 2495,
      orderNumber: "10203040506070",
    });
  });
  it("are read from HTML when there is no plain text", () => {
    const html = `<html><head><style>.x{color:red}</style></head><body><p>Vielen Dank f&uuml;r deine Bestellung!</p>
      <table><tr><td>Bestellnummer:</td><td>998877665</td></tr></table>
      <table><tr><td>1 x Lampe</td><td>30,00&nbsp;&euro;</td></tr><tr><td>Gesamtsumme</td><td>30,00 €</td></tr></table></body></html>`;
    expect(read({ subject: "Bestellbestätigung", html })!.details).toMatchObject({
      orderNumber: "998877665",
      total: 3000,
      items: [{ name: "Lampe", quantity: 1, unitMinor: 3000 }],
    });
  });
  it("passed on by hand name the shop that wrote them, never the person", () => {
    const plain = `---------- Forwarded message ---------
Von: Zalando <info@service-mail.zalando.de>
Datum: 20.12.2026 um 10:12
Betreff: Deine Bestellung
An: lena@example.org

${ORDER}`;
    const find = read({ from: "Lena <lena@example.org>", subject: "Fwd: Deine Bestellung", plain })!;
    expect(find.sender).toBe("info@service-mail.zalando.de");
    expect(find.details).toMatchObject({ shop: "Zalando", orderedOn: "2026-12-20" });
    const bare = read({ from: "lena@example.org", subject: "WG: Deine Bestellung", plain: ORDER })!;
    expect(bare.sender).toBeNull();
    expect(bare.details.orderedOn).toBeNull();
    expect(JSON.stringify([find, bare])).not.toContain("lena@");

    // Some programs leave the subject as it was. Then the line above the old mail or the mailbox gives it away.
    const same = read({ from: "lena@example.org", subject: "Deine Bestellung", plain })!;
    expect(same).toMatchObject({ sender: "info@service-mail.zalando.de", details: { orderedOn: "2026-12-20" } });
    const twice = read({
      from: "Lena <lena.b@gmail.com>",
      subject: "Fwd: Deine Bestellung",
      plain: `---------- Forwarded message ---------\nVon: Lena <lena.b@gmail.com>\nDatum: 22.12.2026\n\n${plain}`,
    })!;
    expect(twice).toMatchObject({ sender: "info@service-mail.zalando.de", details: { orderedOn: "2026-12-20" } });
    const own = read({ from: "Lena <lena.b@gmail.com>", subject: "Deine Bestellung", plain: ORDER })!;
    expect(own.sender).toBeNull();
    expect(own.details.orderedOn).toBeNull();
  });
  it("keep nothing of the text but the facts", () => {
    const find = read({ subject: "Bestellbestätigung", plain: `${ORDER}\nLieferadresse: Lena Beispiel, Testweg 1` });
    expect(JSON.stringify(find)).not.toMatch(/Testweg|Beispiel|Hallo/);
  });
});

describe("the life of an order", () => {
  it.each([
    ["Deine Bestellung 5566778899 ist unterwegs", "shipping"],
    ["Dein Paket wird heute zugestellt", "shipping"],
    ["Dein Paket wurde zugestellt", "delivered"],
    ["Geliefert: Deine Bestellung", "delivered"],
    ["Versandbestätigung zu deiner Bestellung", "shipping"],
    ["Your order has shipped", "shipping"],
    ["Out for delivery: your parcel", "shipping"],
    ["Your order was delivered", "delivered"],
    ["Wir haben deine Retoure erhalten", "return"],
    ["Deine Erstattung ist auf dem Weg", "refund"],
    ["Stornierung deiner Bestellung", "cancelled"],
  ])("%s", (subject, kind) => {
    expect(read({ subject, plain: "Bestellnummer: 5566778899" })?.kind).toBe(kind);
  });
  it("finds the parcel number and who carries it", () => {
    const plain = "Bestellnummer: 5566778899\nSendungsnummer: 0034 0434 1234 5678 9012\nZustellung durch DHL";
    expect(read({ subject: "Deine Bestellung ist unterwegs", plain })!.details).toMatchObject({
      trackingNumber: "00340434123456789012",
      carrier: "dhl",
    });
  });
  it("leaves the number open when there are two parcels", () => {
    const plain = "Bestellnummer: 5566778899\nSendungsnummer: 12345678901\nSendungsnummer: 12345678902";
    expect(read({ subject: "Versandbestätigung", plain })!.details.trackingNumber).toBeNull();
  });
  it("takes a number from the subject", () => {
    expect(read({ subject: "Bestellung #5566778899 wurde versandt", plain: "Hallo" })!.details.orderNumber).toBe(
      "5566778899",
    );
  });
  it("reads the amount of a refund only when there is one", () => {
    const refund = (plain: string) =>
      read({ subject: "Deine Erstattung", plain: `Bestellnummer: 5566778899\n${plain}` });
    expect(refund("Wir erstatten dir 24,95 €.")!.details.refund).toBe(2495);
    expect(refund("Wir erstatten dir 24,95 €.\nErstattung Versand 4,90 €")!.details.refund).toBeNull();
  });
});

/** Invented, in the shape of a large fashion shop: a cut name, a reduction per line and the tax between the prices. */
const INVOICE = `BELEG
BESTELLNUMMER\t55667788990
BESTELLDATUM\t13 Dezember 2026
ZAHLUNGSMETHODE\tKarte 60,48 €
ART.-NR.\tBESCHR.\tGRÖẞE\tFARBE\tMENGE\tSTÜCKPREIS\tRABATT\tMWST.\tMWST.-BETRAG\tGESAMTPREIS
1000000001001\tLange Strickjacke\tM\tBlau\t1\t39,99 €\t-20,00 €\t19%\t3,19 €\t19,99 €
mit Knöpfen
1000000002001\tHose\tL\tGrau\t2\t19,50 €\t19%\t6,23 €\t39,00 €
SEITENTOTAL\t58,99 €
WARENWERT:\t78,99 €
RABATTE:\t-20,00 €
VERSAND:\t1,49 €
MWST. 19%:\t9,66 €
GESAMTSUMME:\t60,48 €`;
const CREDIT = `RÜCKSENDEQUITTUNG
BESTELLNUMMER\t55667788990
ZU ERSTATTENDER BETRAG\tKarte 16,51 €
1000000002001\tHose\tL\tGrau\t1\t19,50 €\t19%\t3,11 €\t19,50 €
WARENWERT:\t19,50 €
RÜCKSENDEGEBÜHR:\t-2,99 €
GESAMTSUMME:\t16,51 €`;
const SHIPPED = `Bestellnummer 55667788990
Lange Strickjacke mit Knöpfen
19,99 €
M
Blau
1000000001001
Hose
19,50 €
L
Grau
1000000002001
Hose
19,50 €
L
Grau
1000000002001
Sendungsnummer
00340434123456789012`;
const TERMS = "Allgemeine Geschäftsbedingungen. Rücksendungen kosten 2,99 €. Es gilt deutsches Recht.";
const invoice = () =>
  read({
    subject: "Bestellstatus: Rechnung im Anhang",
    plain: "Bestellnummer 55667788990\nDie Details stehen auf der Rechnung im Anhang.",
    files: [TERMS, INVOICE],
  });
const shipped = () => read({ subject: "Bestellstatus: Paket ist unterwegs", plain: SHIPPED, sentOn: "2026-12-15" });
const delivered = () =>
  read({ subject: "Bestellstatus: Zugestellt", plain: "Bestellnummer 55667788990", sentOn: "2026-12-17" });
const collected = () =>
  read({ subject: "Deine Rücksendung wurde abgeholt", plain: "Bestellnummer 55667788990", sentOn: "2026-12-20" });
const credited = () =>
  read({
    subject: "Wir haben deine Rücksendung bearbeitet",
    plain: "Bestellnummer 55667788990",
    files: [CREDIT],
    sentOn: "2026-12-23",
  });

describe("PDFs that come with a mail", () => {
  it("give an invoice mail its facts, and the terms beside it do not count", () => {
    const find = invoice()!;
    expect(find.file).toBe(1);
    expect(find.details).toMatchObject({
      orderNumber: "55667788990",
      orderedOn: "2026-12-13",
      total: 6048,
      shipping: 149,
      discount: 2000,
      items: [
        { name: "Lange Strickjacke M Blau", quantity: 1, unitMinor: 3999 },
        { name: "Hose L Grau", quantity: 2, unitMinor: 1950 },
      ],
    });
  });
  it("turn a return into a refund when it is a credit note", () => {
    const find = credited()!;
    expect(find).toMatchObject({ kind: "refund", file: 0 });
    expect(find.details).toMatchObject({ refund: 1651, returned: [{ quantity: 1, unitMinor: 1950 }], total: null });
  });
  it("are left out when they are about another order", () => {
    const find = read({ subject: "Deine Rechnung", plain: "Bestellnummer: 111222333", files: [INVOICE] });
    expect(find?.file).toBeNull();
    expect(find?.details.total).toBeNull();
  });
});

describe("several mails about one order", () => {
  it("are one entry with whole names and the price that was paid", () => {
    const all = bundled(shipped(), invoice(), delivered(), read({ subject: "Bestellung", plain: ORDER }));
    expect(all).toHaveLength(2);
    expect(all[0]).toMatchObject({ kind: "delivered", deliveredOn: "2026-12-17" });
    expect(all[0]!.details).toMatchObject({
      total: 6048,
      discount: null,
      trackingNumber: "00340434123456789012",
      carrier: "dhl",
      orderedOn: "2026-12-13",
    });
    expect(all[0]!.details.items.map((i) => i.name)).toEqual([
      "Lange Strickjacke mit Knöpfen, M, Blau",
      "Hose, L, Grau",
      "Hose, L, Grau",
    ]);
    expect(stepOf(all[0]!, null)).toBe("save");
    const form = formFromMail(all[0]!, { categories: [], currency: "EUR", today: TODAY });
    const input = orderInput.safeParse(toInput(form, { askBusiness: false }));
    expect(input.success && input.data).toMatchObject({ status: "delivered", totalMinor: 6048, discountMinor: 0 });
  });
  it("leave the quantity column out of the name", () => {
    const items = (row: string) =>
      readPurchase(`Bestellnummer 55667788990\n${row}\nGesamtsumme:\t40,00 EUR`, {
        shops: [],
        today: "2026-12-28",
        currency: "EUR",
      }).items.map((i) => i.value.name);
    expect(items("1000000001001 Strickjacke\t1\t40,00 EUR")).toEqual(["Strickjacke"]);
    expect(items("Laufschuh\t42\t40,00 EUR")).toEqual(["Laufschuh 42"]);
  });
  it("read the paid price in front of a crossed-out one", () => {
    const find = read({
      subject: "Paket ist unterwegs",
      plain: "Bestellnummer 55667788990\nWeite Hose\n31,20 € 39,99 €\n29/32\nBlau\n1000000003001",
    });
    expect(find!.details.items).toEqual([{ name: "Weite Hose, 29/32, Blau", quantity: 1, unitMinor: 3120 }]);
  });
  it("never take products that do not explain the total", () => {
    const partly = shipped()!;
    partly.details.items = partly.details.items.slice(0, 1);
    expect(entry(partly, invoice()).details).toMatchObject({ discount: 2000, items: [{ unitMinor: 3999 }, {}] });
    const paper = invoice()!;
    paper.details.items = [];
    expect(entry(partly, paper).details.items).toEqual([]);
    expect(stepOf(entry(partly, paper), null)).toBe("form");
  });
  it("stay apart for two shops with the same number", () => {
    const other = shipped()!;
    other.details.shop = "Lampenladen";
    expect(bundled(invoice(), other)).toHaveLength(2);
  });
  it("ask when only an invoice says that something was bought", () => {
    const only = entry(invoice());
    expect(stepOf(only, null)).toBe("form");
    expect(formFromMail(only, { categories: [], currency: "EUR", today: TODAY }).arrival).toBeNull();
  });
});

describe("money that comes back", () => {
  const line = (id: string, name: string, quantity: number, unitPriceMinor: number | null) => ({
    id,
    name,
    quantity,
    unitPriceMinor,
  });
  const order = (change: Partial<MailOrder> = {}): MailOrder => ({
    id: "o",
    status: "delivered",
    item: "x",
    totalMinor: 6048,
    shippingMinor: 149,
    discountMinor: 0,
    lines: [line("a", "Lange Strickjacke mit Knöpfen, M, Blau", 1, 1999), line("b", "Hose, L, Grau", 2, 1950)],
    returns: [],
    ...change,
  });
  it("is matched to the products of the credit note", () => {
    const back = entry(collected(), credited());
    expect(back.details.sentBackOn).toBe("2026-12-20");
    expect(moneyBack(back, order())).toEqual({ returnId: null, pieces: { b: 1 }, expected: 1950 });
    expect(stepOf(back, order())).toBe("update");
    expect(stepOf(back, null)).toBe("look");
  });
  it("continues a return that is there, and leaves a finished one alone", () => {
    const back = entry(credited());
    expect(moneyBack(back, order({ returns: [{ id: "r", status: "shipped" }] }))?.returnId).toBe("r");
    expect(moneyBack(back, order({ returns: [{ id: "r", status: "refunded" }] }))).toBeNull();
    expect(moneyBack(back, order({ status: "cancelled" }))).toBeNull();
  });
  it("is not recorded when the products are not clear", () => {
    const item = (name: string, unitMinor = 1000) => ({ name, quantity: 1, unitMinor });
    const twins = [line("a", "Hose, M", 1, 1000), line("b", "Hose, M", 1, 1000), line("c", "Schal", 1, 500)];
    expect(returnedPieces(twins, [item("Hose M")])).toBeNull();
    expect(returnedPieces(twins, [item("Mütze")])).toBeNull();
    expect(returnedPieces(twins, [])).toBeNull();
    expect(returnedPieces(twins, [item("x"), item("y"), item("z")])).toEqual({ a: 1, b: 1, c: 1 });
    expect(returnedPieces([line("a", "Schal", 1, 500)], [])).toEqual({ a: 1 });
  });
  it("counts a parcel only while there is something to add", () => {
    const parcel = entry(shipped());
    parcel.details.trackingNumber = null;
    expect(changesFor(parcel, order()).parcel).toBe(false);
    expect(changesFor(parcel, order({ status: "ordered" })).parcel).toBe(true);
  });
});

describe("everything else", () => {
  it.each([
    ["Nur heute: 20 % auf alles", "Bestellnummer: 5566778899"],
    ["Bewerte deine Bestellung", "Bestellnummer: 5566778899"],
    ["Du hast etwas im Warenkorb vergessen", "Gesamtsumme 20,00 €"],
    ["Einladung zum Geburtstag", "Komm vorbei!"],
    ["Dein Passwort", "Code 123456"],
    ["Ergebnis deiner Untersuchung", "Rechnungsbetrag 20,00 €"],
    ["Unsere neue Paketgröße", "Schau vorbei"],
    ["Deine Bestellung", ""],
  ])("is dropped: %s", (subject, plain) => {
    expect(read({ subject, plain })).toBeNull();
  });
});

describe("Gmail's question about forwarding", () => {
  const mail = {
    from: "Gmail Team <forwarding-noreply@google.com>",
    subject: "(#123456789) Gmail-Weiterleitungsbestätigung – E-Mail von lena@example.org empfangen",
    plain: `lena@example.org möchte E-Mails weiterleiten.
Bestätigungscode: 123456789
https://mail-settings.google.com/mail/vf-%5Babc%5D-def
Abbrechen: https://mail-settings.google.com/mail/uf-%5Babc%5D-def`,
  };
  it("is shown with its link and code, without the person's address", () => {
    const find = read(mail)!;
    expect(find.details).toMatchObject({
      confirmUrl: "https://mail-settings.google.com/mail/vf-%5Babc%5D-def",
      confirmCode: "123456789",
    });
    expect(JSON.stringify(find)).not.toContain("lena");
  });
  it("counts only from Google and only with Google's pages", () => {
    expect(read({ ...mail, from: "forwarding-noreply@google.com.evil.example" })).toBeNull();
    const elsewhere = { ...mail, subject: "x", plain: "https://mail-settings.google.com.evil.example/mail/vf-1" };
    expect(read(elsewhere)).toBeNull();
    for (const url of [
      "http://mail.google.com/mail/x",
      "https://mail.google.com@evil.example/",
      "https://a:b@mail.google.com/",
      "javascript:alert(1)",
    ])
      expect(isGoogleConfirmation(url)).toBe(false);
  });
});

describe("hostile mails", () => {
  it("cannot make reading slow", () => {
    const long = 400_000;
    const start = performance.now();
    for (const text of [
      "<",
      "<td",
      "<!--",
      "&#",
      "<script>",
      "a@",
      "Bestellung bei A ",
      "Sendungsnummer 1 ",
      "\t",
      "12.12.",
    ]) {
      const body = text.repeat(Math.ceil(long / text.length));
      for (const plain of [body, body.replaceAll(" ", "\n")])
        read({ subject: "Bestellung ".repeat(2000), from: body, plain, html: body });
    }
    expect(performance.now() - start).toBeLessThan(8000);
  });
  it("leave neither scripts nor hidden parts in the text", () => {
    const text = htmlToText(
      `<script>alert(1)</script><STYLE>x</STYLE><p title="a">Hallo &amp; &lt;b&gt;</p><!-- weg --><svg><text>y</text></svg>ok`,
    );
    expect(text.replace(/\s+/g, " ").trim()).toBe("Hallo & <b> ok");
  });
  it("are checked again when a row is read", () => {
    const details = mailDetails.parse({
      shop: "x".repeat(200),
      total: -5,
      currency: "euro",
      items: [{ name: "", quantity: 0, unitMinor: 1.5 }],
      trackingNumber: "<script>",
      confirmUrl: "https://evil.example",
      extra: "gone",
    });
    expect(Object.values(details).filter((v) => v && !(Array.isArray(v) && v.length === 0))).toEqual([]);
    expect(details).not.toHaveProperty("extra");
  });
});

describe("receiving", () => {
  afterEach(() => vi.unstubAllEnvs());
  const CODE = "0123456789abcdef01234567";
  const setup = (address: string, secret = "s".repeat(24)) => {
    vi.stubEnv("MAIL_IN_ADDRESS", address);
    vi.stubEnv("MAIL_IN_SECRET", secret);
    return mailSetup();
  };
  it("finds the person's code in the address", () => {
    const plus = setup("abc+{code}@mail.example")!;
    expect(plus.addressFor(CODE)).toBe(`abc+${CODE}@mail.example`);
    expect(plus.codeIn(["someone@else.example", `<ABC+${CODE.toUpperCase()}@Mail.example>`])).toBe(CODE);
    expect(plus.codeIn([`abc+${CODE}@evil.example`, `abc+${CODE}x@mail.example`, "abc+@mail.example", ""])).toBeNull();
    expect(setup("{code}@in.example.com")!.codeIn([`${CODE}@in.example.com`])).toBe(CODE);
  });
  it("stays off while something is missing or the password is short", () => {
    expect(setup("abc@mail.example")).toBeNull();
    expect(setup("")).toBeNull();
    expect(setup("{code}@mail.example", "short")).toBeNull();
  });
  it("reads what the service posts, with headers in either spelling", () => {
    const posted = readPosted({
      headers: {
        From: "a@b.example",
        subject: ["Hi", "again"],
        "Message-ID": "<1@b>",
        date: "Mon, 28 Dec 2026 23:30:00 +0000",
      },
      envelope: { to: "x@y.example", recipients: ["x@y.example"] },
      plain: "text",
      html: null,
      attachments: [
        { content: "JVBERi0=", content_type: "application/pdf", file_name: "a.pdf" },
        { content: "AAAA", content_type: "image/png", file_name: "logo.png" },
        "odd",
      ],
    });
    expect(posted).toEqual({
      recipients: ["x@y.example", "x@y.example"],
      id: "<1@b>",
      files: [Buffer.from("%PDF-")],
      mail: { from: "a@b.example", subject: "Hi", plain: "text", html: "", sentOn: "2026-12-29" },
    });
    expect(readPosted({ plain: "x" })).toBeNull();
    expect(readPosted(null)).toBeNull();
  });
});

describe("pictures in a mail", () => {
  const img = (name: string, file: string) => `<img alt="${name}" src="https://pics.example.com/${file}">`;
  const row = (name: string, price: string) => `<table><tr><td>${name}</td><td>${price}</td></tr></table>`;
  it("are kept for the products only, one for each and as they are written", () => {
    const find = read({
      subject: "Deine Bestellung ist unterwegs",
      html: `${img("Zalando", "logo.png")}<img src="https://track.example.com/open.gif" alt="">
        <p>Bestellnummer: 10203040506070</p>
        ${img("Wollm&uuml;tze", "1?view=front&amp;auth=A1")}${img("Wollm&uuml;tze", "1?view=back&amp;auth=B2")}
        <img alt="Wollschal" src="http://pics.example.com/2">
        ${row("1 x Wollm&uuml;tze", "24,95 &euro;")}${row("1 x Wollschal", "19,95 &euro;")}`,
    })!;
    expect(find.details.items.map((i) => i.name)).toEqual(["Wollmütze", "Wollschal"]);
    expect(find.details.pictures).toEqual([
      { name: "Wollmütze", link: "https://pics.example.com/1?view=front&auth=A1" },
    ]);
  });
  it("are read again with the same care, because anyone can write to an address", () => {
    const ok = { name: "Hut", link: "https://pics.example.com/1" };
    expect(mailDetails.parse({ pictures: [ok] }).pictures).toEqual([ok]);
    for (const link of [
      "http://a.example/1",
      "javascript:alert(1)",
      "file:///etc/passwd",
      `https://a.de/${"x".repeat(600)}`,
    ])
      expect(mailDetails.parse({ pictures: [{ name: "Hut", link }] }).pictures, link).toEqual([]);
    expect(picturesInMail(`<img ${"a ".repeat(200_000)}`)).toEqual([]);
  });
  it("go to the product they name, and to none when that is not clear", () => {
    const items = [
      { id: "a", name: "Pullover, M, blau" },
      { id: "b", name: "Hose, 30, schwarz" },
      { id: "c", name: "Pullover, M, grün" },
      { id: "d", name: "Hosenträger, schwarz" },
    ];
    const p = (name: string, n: number) => ({ name, link: `https://pics.example.com/${n}` });
    expect(Object.fromEntries(matchPictures(items, [p("Pullover", 1), p("Hose", 2), p("Pullover", 3)]))).toEqual({
      a: "https://pics.example.com/1",
      b: "https://pics.example.com/2",
      c: "https://pics.example.com/3",
    });
    // Three pictures for two pullovers.
    expect(matchPictures(items, [p("Pullover", 1), p("Pullover", 2), p("Pullover", 3)]).size).toBe(0);
    // The same product in two sizes.
    expect(matchPictures(items, [p("PULLOVER", 1)]).size).toBe(2);
  });
});
