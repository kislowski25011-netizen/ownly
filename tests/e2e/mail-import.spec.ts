import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, watchErrors } from "./support";

process.loadEnvFile(".env.local");
const basic = (password: string) => ({
  Authorization: `Basic ${Buffer.from(`service:${password}`).toString("base64")}`,
});

/** What the receiving service would post. All shops' mails here are invented. */
const post = (
  request: APIRequestContext,
  to: string,
  mail: Record<string, unknown>,
  password = process.env.MAIL_IN_SECRET!,
) =>
  request.post("/api/mail/incoming", {
    headers: basic(password),
    data: {
      headers: {
        from: "Zalando <info@service-mail.zalando.de>",
        date: new Date().toUTCString(),
        subject: mail.subject,
      },
      envelope: { to, from: "x@example.org", recipients: [to] },
      plain: mail.plain ?? "",
      html: mail.html ?? "",
      attachments: mail.attachments ?? [],
    },
  });
const ORDER = {
  subject: "Deine Bestellung ist eingegangen",
  plain: `Vielen Dank für deine Bestellung!
Bestellnummer: 10203040506070
1 x Wollmütze grau
24,95 €
Gesamtsumme 24,95 €`,
};

/** A PDF with one line of text per row, a wide gap between its cells. */
function pdf(rows: string[][]) {
  const text = rows
    .flatMap((row, y) => row.map((cell, x) => `BT /F1 8 Tf ${20 + x * 130} ${780 - y * 16} Td (${cell}) Tj ET`))
    .join("\n");
  const parts = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${text.length}>>stream\n${text}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
  ];
  let file = "%PDF-1.4\n";
  const places = parts.map((part, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj${part}endobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const start = file.length;
  file += `xref\n0 6\n0000000000 65535 f \n${places.join("")}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`;
  return [
    {
      content_type: "application/pdf",
      file_name: "paper.pdf",
      content: Buffer.from(file, "latin1").toString("base64"),
    },
  ];
}

async function createAddress(page: Page) {
  await page.goto("/settings#mail");
  await page.getByRole("button", { name: "Create address" }).click();
  const button = page.getByRole("button", { name: "Copy your address" });
  await expect(button).toBeVisible();
  return (await button.innerText()).trim();
}

test("an order arrives by email, is accepted, shipped and delivered", async ({ page, request }) => {
  const errors = watchErrors(page);
  await newAccount(page);
  const address = await createAddress(page);
  await expectAccessible(page);
  expect(address).toMatch(/^orders\+[0-9a-f]{24}@mail\.example$/);
  await expect(page.getByText("No email has arrived yet.")).toBeVisible();

  expect((await post(request, address, ORDER)).status()).toBe(200);
  expect((await post(request, address, { subject: "Nur heute 20 % Rabatt", plain: "Bestell jetzt" })).status()).toBe(
    200,
  );
  await post(request, address, {
    subject: "Deine Bestellung ist unterwegs",
    plain: "Bestellnummer: 10203040506070\nSendungsnummer: 00340434123456789012",
  });
  await page.goto("/orders");
  const list = page.getByRole("region", { name: /From your emails/ });
  // Both mails are about one order, so they are one entry.
  await expect(list.getByRole("listitem").filter({ has: page.getByRole("heading") })).toHaveCount(1);
  await expect(list).toContainText("Wollmütze grau");
  await expect(list).toContainText("info@service-mail.zalando.de");
  await expect(list).toContainText("00340434123456789012");
  await expect(list).toContainText("DHL");
  await expectAccessible(page);
  await list.getByRole("button", { name: "Accept: Wollmütze grau" }).click();
  await expect(list).toHaveCount(0);

  await post(request, address, { subject: "Dein Paket wurde zugestellt", plain: "Bestellnummer: 10203040506070" });
  // The same confirmation again does not come back.
  await post(request, address, { ...ORDER, plain: `${ORDER.plain}\n.` });
  await page.reload();
  await expect(list).toContainText("Delivered");
  await list.getByRole("button", { name: "Accept: Wollmütze grau" }).click();
  await expect(list).toHaveCount(0);
  await page
    .getByRole("link", { name: /Wollmütze grau/ })
    .first()
    .click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await expect(page.getByText("00340434123456789012").first()).toBeVisible();
  await expect(page.getByText(/24[.,]95/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("invoice, parcel and refund become finished orders with their PDFs in one press", async ({ page, request }) => {
  const errors = watchErrors(page);
  await newAccount(page);
  const address = await createAddress(page);
  const day = (n: number) => new Date(Date.now() - n * 86_400_000);
  const german = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  for (const [number, name] of [
    ["55667788990", "Strickjacke"],
    ["55667788991", "Regenmantel"],
  ] as const) {
    const about = `Bestellnummer: ${number}`;
    await post(request, address, {
      subject: "Bestellstatus: Rechnung im Anhang",
      plain: about,
      attachments: pdf([
        ["BELEG"],
        ["Bestellnummer", number],
        ["Bestelldatum", german(day(12))],
        [`1000000001001 ${name}`, "1", "40,00 EUR"],
        ["Versand:", "1,50 EUR"],
        ["Gesamtsumme:", "41,50 EUR"],
      ]),
    });
    await post(request, address, { subject: "Bestellstatus: Paket ist unterwegs", plain: about });
    await post(request, address, { subject: "Bestellstatus: Zugestellt", plain: about });
  }
  await post(request, address, {
    subject: "Wir haben deine Rücksendung bearbeitet",
    plain: "Bestellnummer: 55667788990",
    attachments: pdf([
      ["RETOURENBELEG"],
      ["Bestellnummer", "55667788990"],
      ["1000000001001 Strickjacke", "1", "40,00 EUR"],
      ["Rücksendekosten:".replace("ü", "\xfc"), "-2,99 EUR"],
      ["Gesamtsumme:", "37,01 EUR"],
    ]),
  });
  await page.goto("/orders");
  const list = page.getByRole("region", { name: /From your emails/ });
  await expect(list.getByRole("heading", { level: 3 })).toHaveCount(2);
  await expect(list).toContainText("With invoice and credit note as PDF");
  await expect(list).toContainText("Accepting records the refund as received");
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await expectNoOverflow(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await list.getByRole("button", { name: "Accept all 2" }).click();
  await expect(page.getByText("2 entries accepted")).toBeVisible();
  await expect(list).toHaveCount(0);

  await page
    .getByRole("link", { name: /Strickjacke/ })
    .first()
    .click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await expect(page.getByText(/37[.,]01/).first()).toBeVisible();
  await page.goto("/documents");
  for (const title of ["Invoice 55667788990", "Credit note 55667788990", "Invoice 55667788991"])
    await expect(page.getByText(title).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("what is missing is asked in the form, and removing leaves nothing", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await newAccount(page);
  const address = await createAddress(page);
  await expectNoOverflow(page);
  await post(request, address, { subject: "Deine Bestellung", plain: "Bestellnummer: 777888999\nGesamtsumme 40,00 €" });
  await post(request, address, {
    subject: "Deine Erstattung",
    plain: "Bestellnummer: 555444333\nWir erstatten 12,00 €",
  });
  await page.goto("/orders");
  const list = page.getByRole("region", { name: /From your emails/ });
  await expect(list).toContainText("Something is missing");
  await expectNoOverflow(page);
  await expectAccessible(page);
  await list.getByRole("button", { name: "Remove Zalando" }).last().click();
  await expect(list).not.toContainText("555444333");

  await list.getByRole("link", { name: "Check: Zalando" }).click();
  await expect(page.getByText("Filled in from an email by info@service-mail.zalando.de")).toBeVisible();
  await page.getByLabel("Product", { exact: true }).fill("Lamp");
  await page.getByRole("button", { name: "Add order" }).click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  await page.goto("/orders");
  await expect(page.getByRole("link", { name: /Lamp/ }).first()).toBeVisible();
  await expect(list).toHaveCount(0);
});

test("the receiving address only takes what the service sends", async ({ page, request }) => {
  await newAccount(page);
  const address = await createAddress(page);
  expect((await post(request, address, ORDER, "wrong")).status()).toBe(401);
  expect((await request.post("/api/mail/incoming", { data: {} })).status()).toBe(401);
  expect((await post(request, `orders+${"0".repeat(24)}@mail.example`, ORDER)).status()).toBe(404);
  expect((await post(request, "someone@else.example", ORDER)).status()).toBe(404);
  expect((await post(request, address, { subject: "x", plain: "x".repeat(2_100_000) })).status()).toBe(413);
  const broken = await request.post("/api/mail/incoming", {
    headers: { ...basic(process.env.MAIL_IN_SECRET!), "Content-Type": "text/plain" },
    data: "{",
  });
  expect(broken.status()).toBe(400);

  // A new address ends the old one.
  await page.getByRole("button", { name: "New address" }).click();
  await page.getByRole("button", { name: "Replace address" }).click();
  await expect(page.getByRole("button", { name: "Copy your address" })).not.toHaveText(address);
  expect((await post(request, address, ORDER)).status()).toBe(404);
  await page.goto("/orders");
  await expect(page.getByRole("region", { name: /From your emails/ })).toHaveCount(0);
});

test("Gmail's question leads to Google and shows no foreign link", async ({ page, request }) => {
  await newAccount(page);
  const address = await createAddress(page);
  const google = (plain: string) =>
    request.post("/api/mail/incoming", {
      headers: basic(process.env.MAIL_IN_SECRET!),
      data: {
        headers: {
          from: "Gmail Team <forwarding-noreply@google.com>",
          subject: "(#123456789) Gmail Forwarding Confirmation",
        },
        envelope: { to: address },
        plain,
      },
    });
  await google("https://mail-settings.google.com.evil.example/mail/vf-1 https://mail-settings.google.com/mail/vf-abc");
  await page.goto("/orders");
  await expect(page.getByRole("link", { name: "Confirm at Google" })).toHaveAttribute(
    "href",
    "https://mail-settings.google.com/mail/vf-abc",
  );
  await expect(page.getByRole("button", { name: "Copy code 123456789" })).toBeVisible();
});

test("the shop's pictures from a mail become the photos of the right products", async ({ page, request }) => {
  const errors = watchErrors(page);
  await newAccount(page);
  const address = await createAddress(page);
  const product = (name: string, file: number, price: string) =>
    `<img alt="${name}" src="https://pics.example.com/${file}"><table><tr><td>1 x ${name}</td><td>${price}</td></tr></table>`;
  await post(request, address, {
    subject: "Deine Bestellung ist eingegangen",
    html: `<p>Bestellnummer: 30405060708090</p>${product("Wollschal", 1, "19,95 &euro;")}
      ${product("Filzhut", 2, "30,00 &euro;")}<p>Gesamtsumme 49,95 &euro;</p>`,
  });
  // The shop is played here: it answers for the first product only.
  const asked: string[] = [];
  await page.route("**/api/photos/*/shop", async (route) => {
    asked.push(route.request().url());
    if (asked.length > 1) return route.fulfill({ status: 404 });
    return route.fulfill({
      contentType: "application/octet-stream",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
  });
  await page.goto("/orders");
  await page.getByRole("button", { name: /^Accept: Wollschal/ }).click();
  await expect(page.getByRole("img", { name: "Your photo of Wollschal" }).first()).toBeVisible();
  await expect.poll(() => asked.length).toBe(2);
  expect(new Set(asked).size).toBe(2);
  await page
    .getByRole("link", { name: /Wollschal/ })
    .first()
    .click();
  await page.waitForURL(/\/orders\/[0-9a-f-]{36}/);
  const products = page.getByRole("region", { name: "Products" });
  const hat = products.getByRole("listitem").filter({ hasText: "Filzhut" });
  await expect(hat.getByRole("img", { name: "No photo yet" })).toBeVisible();
  await expect(hat).toContainText("Not sent back");
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 800 });
  await expectNoOverflow(page);
  // The answer for the second product is an expected "not found".
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
});
