import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { expectAccessible, SAMPLE_STATE, newAccount, signUp, watchErrors } from "./support";

const toast = (page: Page, text: string) => expect(page.getByText(text, { exact: true }).last()).toBeVisible();
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

test("from signup to a refunded return", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  const email = await signUp(page);

  await test.step("onboarding leads to a first order", async () => {
    await page.getByLabel("Monthly shopping budget").fill("200,50");
    await page.getByRole("button", { name: "Continue" }).click();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Get started" }).click();
    await page.waitForURL(/orders\/new|overview/);
    await page.goto("/orders/new");
  });

  await test.step("mistakes are explained next to the field", async () => {
    await page.getByRole("button", { name: "Add order" }).click();
    await expect(page.getByRole("textbox", { name: "Product" })).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator(":focus")).toHaveAttribute("aria-invalid", "true");
    await expectAccessible(page);
  });

  await test.step("add an order with two products", async () => {
    await page.getByLabel("Shop").fill("Zalando");
    await page.getByLabel("Ordered on").fill(daysAgo(10));
    await page.getByLabel("Status").selectOption("delivered");
    await page.getByLabel("Delivered on").fill(daysAgo(6));
    await page.getByRole("textbox", { name: "Product" }).fill("Linen shirt");
    await page.getByLabel("Price each").fill("49,95");
    await page.getByRole("button", { name: "Add product" }).click();
    await page.getByRole("textbox", { name: "Product" }).nth(1).fill("Wool scarf");
    await page.getByLabel("Price each").nth(1).fill("30");
    await page.getByLabel("Price each").nth(1).blur();
    await expect(page.getByLabel("You paid")).toHaveValue("79,95");
    await page.getByRole("button", { name: "Add order" }).click();
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
    await expect(page.getByText(/^Return until/)).toBeVisible();
  });
  const order = page.url();

  await test.step("the overview and the budget know about it", async () => {
    await page.goto("/overview");
    await expect(page.getByRole("main")).toContainText("Linen shirt");
    await page.goto("/spending?month=" + daysAgo(10).slice(0, 7));
    await expect(page.getByRole("main")).toContainText("79,95");
    await expect(page.getByRole("main")).toContainText("200,50");
  });

  await test.step("send one product back", async () => {
    await page.goto(order);
    await page.getByRole("link", { name: "Start return" }).click();
    await page.getByLabel(/Linen shirt/).check();
    await expect(page.getByLabel("Refund you expect")).toHaveValue("49,95");
    await page.getByRole("button", { name: "Start return" }).click();
    await page.waitForURL(/returns\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "I sent it back" }).click();
    await page.getByLabel("Tracking number").fill("RET1234567");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Return updated");
    await page.getByRole("button", { name: "Write to the shop" }).click();
    await expect(page.getByLabel("Message")).toHaveValue(/Linen shirt/);
    await page.keyboard.press("Escape");
  });

  await test.step("the refund lowers the spending", async () => {
    const main = page.getByRole("button", { name: "Money arrived" });
    if (!(await main.isVisible())) {
      await page.getByRole("button", { name: "Something else happened" }).click();
      await page.getByLabel("New status").selectOption("refunded");
    } else await main.click();
    await page.getByLabel("Amount received").fill("44,95");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("main")).toContainText("44,95");
    await page.goto("/spending?month=" + daysAgo(10).slice(0, 7));
    await expect(page.getByRole("main")).toContainText("35,00");
  });

  await test.step("log out and in again", async () => {
    await page.getByRole("button", { name: /Alex/ }).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/spending"));
    await page.goto(order);
    await page.waitForURL("**/login?next=*");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("wrong password 1");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Email or password is not correct.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(email);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL(order);
  });

  await test.step("take the data along, then delete the account", async () => {
    await page.goto("/settings");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download my data" }).click(),
    ]);
    const files = unzipSync(await readFile(await download.path()));
    expect(strFromU8(files["records.json"])).toContain("Linen shirt");
    await page.getByRole("button", { name: "Delete account" }).click();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.waitForURL("**/login?notice=account-deleted");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText("Email or password is not correct.")).toBeVisible();
  });
  expect(errors).toEqual([]);
});

test("documents and warranties", async ({ page }) => {
  await newAccount(page);
  await page.goto("/documents");
  const upload = async (name: string, buffer: Buffer) => {
    await page
      .getByRole("button", { name: /Upload/ })
      .first()
      .click();
    await page.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer });
    await page.getByRole("dialog").getByRole("button", { name: "Upload" }).click();
  };
  await test.step("a renamed web page is refused", async () => {
    await upload("invoice.png", Buffer.from("<html><script>alert(1)</script></html>"));
    await expect(page.getByRole("alert").filter({ hasText: /\w/ })).toBeVisible();
    await page.keyboard.press("Escape");
  });
  await test.step("a real image is stored, shown and searchable", async () => {
    await upload("receipt.png", PNG);
    await page.waitForURL(/documents\/[0-9a-f-]{36}$/);
    await page.getByLabel("Name").fill("Headphones invoice");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Headphones invoice");
    await page.goto("/documents?q=headph");
    await expect(page.getByRole("link", { name: /Headphones invoice/ })).toBeVisible();
    await page.goto("/documents?q=nothing");
    await expect(page.getByRole("link", { name: /Headphones invoice/ })).toHaveCount(0);
  });
});

test("a budget for a period of the user's own", async ({ page }) => {
  await newAccount(page);
  await page.goto("/spending");
  await page.getByRole("button", { name: "Add period" }).click();
  await page.getByLabel("Name").fill("Ramadan");
  await page.getByLabel("From").fill("2027-02-08");
  await page.getByLabel("Until").fill("2027-01-01");
  await page.getByLabel("Amount").fill("150");
  await page.getByRole("button", { name: "Save budget" }).click();
  await expect(page.getByLabel("Until")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Until").fill("2027-03-09");
  await page.getByRole("button", { name: "Save budget" }).click();
  await expect(page.getByRole("main")).toContainText("Ramadan");
  await page.getByRole("button", { name: "Remove Ramadan" }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: /Remove/ })
    .click();
  await expect(page.getByRole("button", { name: "Remove Ramadan" })).toHaveCount(0);
});

test.describe("sample account", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("the assistant answers from the records without a model", async ({ page }) => {
    await page.goto("/assistant");
    const ask = async (question: string) => {
      await page.getByLabel("Your question").fill(question);
      await page.getByRole("button", { name: "Send" }).click();
    };
    await ask("What can I still return?");
    await expect(page.getByText(/You can probably still return/)).toBeVisible();
    await ask("Wie viel habe ich diesen Monat ausgegeben?");
    await expect(page.getByText(/You spent .* in /)).toBeVisible();
    await expectAccessible(page);
    await page.locator('main a[href^="/orders/"]').first().click();
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);

    // The conversation is still there later, with question and answer.
    await page.goto("/assistant");
    await page.getByRole("navigation", { name: "Earlier questions" }).getByRole("link").first().click();
    await expect(page.getByText(/You can probably still return/)).toBeVisible();
    await expect(page.getByRole("main").getByText("What can I still return?").last()).toBeVisible();
    await expect(page.getByText(/You spent .* in /)).toBeVisible();
  });

  test("orders can be searched, filtered and shared as an address", async ({ page }) => {
    await page.goto("/orders");
    const rows = page.locator('main a[href^="/orders/"]:not([href$="/new"])');
    const all = await rows.count();
    expect(all).toBeGreaterThan(5);
    await page.getByRole("searchbox").fill("zalando");
    await page.waitForURL(/q=zalando/);
    await expect.poll(() => rows.count()).toBeLessThan(all);
    await page.reload();
    await expect(page.getByRole("searchbox")).toHaveValue("zalando");
  });

  test("someone else's address shows nothing", async ({ page, browser }) => {
    await page.goto("/orders");
    const href = await page.locator('main a[href^="/orders/"]:not([href$="/new"])').first().getAttribute("href");
    const stranger = await (await browser.newContext({ storageState: undefined })).newPage();
    await newAccount(stranger, "Sam");
    await stranger.goto(href!);
    await expect(stranger.getByRole("main")).toContainText(/not found|does not exist|no longer/i);
  });
});

test("the assistant and the export refuse strangers", async ({ playwright, baseURL }) => {
  const as = (storageState?: string) => playwright.request.newContext({ baseURL, storageState });
  const [visitor, member] = await Promise.all([as(), as(SAMPLE_STATE)]);
  const message = { message: "Where is my latest order?" };
  expect((await visitor.post("/api/assistant", { data: message, headers: { origin: baseURL! } })).status()).toBe(401);
  expect((await visitor.get("/api/export")).status()).toBe(401);
  // Signed in, but the request was started by another website.
  expect(
    (await member.post("/api/assistant", { data: message, headers: { origin: "https://evil.example" } })).status(),
  ).toBe(403);
  expect((await member.post("/api/assistant", { data: message })).status()).toBe(403);
  expect((await member.post("/api/assistant", { data: message, headers: { origin: baseURL! } })).status()).toBe(200);
});

test("landing page demo and waitlist", async ({ page }) => {
  await page.goto("/");
  const demo = page.getByRole("group", { name: "Move through time" });
  const before = await page.getByRole("main").innerText();
  await demo.getByRole("button").last().click();
  await expect.poll(() => page.getByRole("main").innerText()).not.toBe(before);
  await page.getByLabel("Email").first().fill(`wait-${Date.now()}@example.com`);
  await page.getByRole("button", { name: "Notify me" }).click();
  await expect(page.getByText("You are on the list.")).toBeVisible();
});

test("a forgotten password can be replaced", async ({ page, request }) => {
  const email = await newAccount(page);
  await page.context().clearCookies();
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button").first().click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  // The local Supabase delivers to Mailpit instead of a real inbox.
  const mailpit = "http://127.0.0.1:54324/api/v1";
  let id = "";
  await expect
    .poll(async () => {
      const found = await (await request.get(`${mailpit}/search`, { params: { query: `to:${email}` } })).json();
      return (id = found.messages[0]?.ID ?? "");
    })
    .not.toBe("");
  const { HTML } = await (await request.get(`${mailpit}/message/${id}`)).json();
  // The mail names the address from the settings of Supabase, which is not the port of every checkout.
  const { pathname, search } = new URL(HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&"));
  await page.goto(pathname + search);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/update-password");
  await page.getByLabel("New password").fill("a different horse 2");
  await page.getByRole("button").first().click();
  await page.waitForURL("**/overview**");
});
