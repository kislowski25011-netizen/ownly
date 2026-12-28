import { afterEach, describe, expect, it, vi } from "vitest";
import { mailSetup } from "@/features/mail/address";
import { htmlToText } from "@/features/mail/content";
import { isComplete, isGoogleConfirmation, mailDetails } from "@/features/mail/find";
import { formFromMail } from "@/features/mail/form";
import { readPosted } from "@/features/mail/posted";
import { readMail, type IncomingMail } from "@/features/mail/read";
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
    const form = formFromMail(find, { categories: [], currency: "EUR", today: TODAY });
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
      attachments: [{ content: "…" }],
    });
    expect(posted).toEqual({
      recipients: ["x@y.example", "x@y.example"],
      id: "<1@b>",
      mail: { from: "a@b.example", subject: "Hi", plain: "text", html: "", sentOn: "2026-12-29" },
    });
    expect(readPosted({ plain: "x" })).toBeNull();
    expect(readPosted(null)).toBeNull();
  });
});
