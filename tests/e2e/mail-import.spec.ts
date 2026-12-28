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
  // The parcel waits until its order is there.
  await expect(list.getByRole("listitem").filter({ has: page.getByRole("heading") })).toHaveCount(1);
  await expect(list).toContainText("Wollmütze grau");
  await expect(list).toContainText("info@service-mail.zalando.de");
  await expectAccessible(page);

  await list.getByRole("button", { name: "Accept: Wollmütze grau" }).click();
  await expect(list).toContainText("00340434123456789012");
  await expect(list).toContainText("DHL");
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
