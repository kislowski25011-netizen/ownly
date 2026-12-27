import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, watchErrors } from "./support";

const PNG_START = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const TEN_MIB = 10 * 1024 * 1024;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const german = (day: string) => day.split("-").reverse().join(".");
const add = (page: Page) => page.getByRole("button", { name: "Add order" }).click();
const saved = (page: Page) => page.waitForURL(/orders\/[0-9a-f-]{36}$/);
const orderLinks = (page: Page) => page.getByRole("main").locator('a[href^="/orders/"]:not([href="/orders/new"])');

/** An invented shop. Printed by the browser, so the test reads a real PDF. */
const invoice = (ordered: string) => `<meta charset="utf-8">
  <p>Rechnungsnummer: RE-2026-0815<br>Rechnungsdatum: ${german(ordered)}</p>
  <b>Nordlicht Keramik GmbH</b><p>Lena Beispiel<br>Testweg 1<br>12345 Musterstadt</p>
  <p>Bestellnummer: LF-2026-10483<br>Bestelldatum: ${german(ordered)}</p>
  <table style="width:100%"><tr><th>Artikel<th>Menge<th>Einzelpreis<th>Gesamt
  <tr><td>Teetasse blau, 300 ml<td>2<td>12,50 €<td>25,00 €
  <tr><td>Kerzenhalter Eiche<td>1<td>34,00 €<td>34,00 €
  <tr><td colspan="3">Versandkosten<td>4,90 €
  <tr><td colspan="3">Gesamtbetrag<td>63,90 €</table>`;

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("four answers are enough, and the shop is one tap the next time", async ({ page }) => {
    const errors = watchErrors(page);
    await newAccount(page);
    await page.goto("/orders/new");
    await expectNoOverflow(page);
    await page.getByLabel("Shop").fill("Nordlicht Keramik");
    await page.getByText("Today", { exact: true }).click();
    await page.getByRole("textbox", { name: "Product" }).fill("Teacup");
    await page.getByLabel("You paid").fill("12,50");
    await expect(page.getByText(/^Return by .+ \(estimated\)$/)).toBeVisible();
    await add(page);
    await saved(page);
    // The day of the order was never asked, so it must not be shown as known.
    await expect(page.getByRole("main")).not.toContainText("Ordered on");
    await page.goto("/orders/new");
    await page.getByRole("button", { name: "Nordlicht Keramik" }).click();
    await expect(page.getByRole("combobox", { name: "Shop" })).toHaveValue("Nordlicht Keramik");
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });

  test("an amount that can't be read is never dropped", async ({ page }) => {
    await newAccount(page);
    await page.goto("/orders/new");
    await page.getByLabel("Shop").fill("Nordlicht Keramik");
    await page.getByText("Today", { exact: true }).click();
    await page.getByRole("textbox", { name: "Product" }).fill("Teacup");
    await page.getByLabel("You paid").fill("about 12");
    await add(page);
    await expect(page.getByText("An amount can't be read. Nothing was saved yet.")).toBeVisible();
    await expect(page.getByLabel("You paid")).toBeFocused();
    await expect(page.getByLabel("You paid")).toHaveValue("about 12");
    expect(page.url()).toContain("/orders/new");
  });
});

test("a draft survives a reload and never reaches another account", async ({ page }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Nordlicht Keramik");
  await page.getByRole("textbox", { name: "Product" }).fill("A secret present");
  await page.reload();
  await expect(page.getByText("Your draft is still here.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Product" })).toHaveValue("A secret present");
  await page.context().clearCookies();
  await newAccount(page, "Kim");
  await page.goto("/orders/new");
  await expect(page.getByLabel("Shop")).toHaveValue("");
  await expect.poll(() => page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain("secret present");
  await expect(page.getByText("Your draft is still here.")).toHaveCount(0);
});

test("a lost answer does not make a second order", async ({ page }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Nordlicht Keramik");
  await page.getByText("Yesterday", { exact: true }).click();
  await page.getByRole("textbox", { name: "Product" }).fill("Teacup");
  await page.getByLabel("You paid").fill("12,50");
  let lost = 0;
  await page.route("**/orders/new", async (route) => {
    if (route.request().method() !== "POST" || lost > 0) return route.fallback();
    lost++;
    // The server saves, the answer never arrives.
    await route.fetch();
    await route.abort("connectionreset");
  });
  await add(page);
  await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
  expect(lost).toBe(1);
  await add(page);
  await saved(page);
  await page.goto("/orders");
  await expect(orderLinks(page)).toHaveCount(1);
});

test("a second tab can't overwrite a newer version", async ({ page, context }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Nordlicht Keramik");
  await page.getByText("Today", { exact: true }).click();
  await page.getByRole("textbox", { name: "Product" }).fill("Teacup");
  await page.getByLabel("You paid").fill("12,50");
  await add(page);
  await saved(page);
  const edit = `${page.url()}/edit`;
  const other = await context.newPage();
  await other.goto(edit);
  await page.goto(edit);
  await page.getByRole("textbox", { name: "Product" }).fill("Large teacup");
  await page.getByRole("button", { name: "Save changes" }).click();
  await saved(page);
  await other.getByRole("textbox", { name: "Product" }).fill("Saucer");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
  await expect(other.getByRole("textbox", { name: "Product" })).toHaveValue("Saucer");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Large teacup");
});

test("an invoice fills in the form on the device and is kept with the order", async ({ page, browser }) => {
  const errors = watchErrors(page);
  const printer = await browser.newPage();
  await printer.setContent(invoice(daysAgo(6)));
  const pdf = await printer.pdf();
  await printer.close();

  await newAccount(page);
  await page.goto("/orders/new");
  const sent: string[] = [];
  page.on("request", (r) => r.method() !== "GET" && sent.push(r.url()));
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "invoice.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.getByText("Filled in what is clear.", { exact: false })).toBeVisible();
  await expect(page.getByLabel("Shop")).toHaveValue(/Nordlicht Keramik/);
  await expect(page.getByRole("textbox", { name: "Product" }).first()).toHaveValue("Teetasse blau, 300 ml");
  await expect(page.getByLabel("You paid")).toHaveValue("63,90");
  await expect(page.getByLabel("Order number")).toHaveValue("LF-2026-10483");
  await expect(page.getByLabel("Ordered on")).toHaveValue(daysAgo(6));
  await expect(page.getByText("Found:").first()).toBeVisible();
  // Reading happened here: nothing has left the browser before the person saves.
  expect(sent).toEqual([]);
  await expectAccessible(page);

  await page.getByText("Today", { exact: true }).click();
  await add(page);
  await saved(page);
  await page.goto("/documents");
  await expect(page.getByRole("link", { name: /invoice/ }).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a copied order mail fills in the form", async ({ page }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByRole("button", { name: "Paste text" }).click();
  await page
    .getByLabel("Text of the order")
    .fill(
      `Danke für deine Bestellung bei Zalando\nBestellnummer: 10203040506070\nBestelldatum: ${german(daysAgo(3))}\nGesamtsumme: 49,95 €`,
    );
  await page.getByRole("button", { name: "Read the details" }).click();
  await expect(page.getByLabel("Shop")).toHaveValue("Zalando");
  await expect(page.getByLabel("You paid")).toHaveValue("49,95");
  await expect(page.getByLabel("Order number")).toHaveValue("10203040506070");
});

test("a file of exactly 10 MB arrives, one byte more is refused before it is sent", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await newAccount(page);
  await page.goto("/documents");
  await page
    .getByRole("button", { name: /Upload/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  const choose = (size: number) =>
    page
      .locator('input[type="file"]')
      .setInputFiles({
        name: "large.png",
        mimeType: "image/png",
        buffer: Buffer.concat([PNG_START, Buffer.alloc(size - 8)]),
      });
  await choose(TEN_MIB + 1);
  await expect(dialog.getByText("This file is larger than 10 MB.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Upload" })).toBeDisabled();
  await choose(TEN_MIB);
  await dialog.getByRole("button", { name: "Upload" }).click();
  await page.waitForURL(/documents\/[0-9a-f-]{36}$/);

  // The address of the file stays valid, only the short-lived one behind it changes.
  const link = `/api${new URL(page.url()).pathname}/file`;
  expect((await (await page.request.get(link)).body()).length).toBe(TEN_MIB);
  const download = await page.request.get(`${link}?download=1`);
  expect(download.headers()["content-disposition"]).toMatch(/^attachment;.*large\.png/);
  const stranger = await browser.newPage();
  await newAccount(stranger, "Kim");
  expect((await stranger.request.get(link)).status()).toBe(404);
  await stranger.close();
});
