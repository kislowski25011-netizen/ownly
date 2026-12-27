import { expect, test } from "@playwright/test";
import { expectAccessible, newAccount, SAMPLE_STATE, watchErrors } from "./support";

process.loadEnvFile(".env.local");
const JOB = { Authorization: `Bearer ${process.env.CRON_SECRET}` };
const isoDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test("a different budget for every month", async ({ page }) => {
  await newAccount(page);
  await page.goto("/spending");
  await page.getByRole("button", { name: "Plan months" }).click();
  const dialog = page.getByRole("dialog");
  const fields = dialog.getByRole("textbox");
  await expect(fields).toHaveCount(6);
  await fields.nth(1).fill("300");
  await fields.nth(2).fill("250");
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Save budgets" }).click();
  await expect(dialog).toHaveCount(0);

  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByRole("main")).toContainText("This month has not started yet.");
  await expect(page.getByText(/300,00\s€ left of 300,00\s€/)).toBeVisible();
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page.getByText(/250,00\s€ left of 250,00\s€/)).toBeVisible();

  // An emptied month goes back to having no budget of its own.
  await page.getByRole("button", { name: "Plan months" }).click();
  await fields.nth(2).fill("");
  await dialog.getByRole("button", { name: "Save budgets" }).click();
  await expect(page.getByText(/250,00\s€/)).toHaveCount(0);
});

test("from a product name to a shop rule and an email", async ({ page, request }) => {
  const email = await newAccount(page);
  await test.step("the category is suggested and can be changed", async () => {
    await page.goto("/orders/new");
    await page.getByLabel("Shop").fill("Lampenladen");
    await page.getByText("Another day").click();
    await page.getByLabel("Delivered on").fill(isoDay(-18));
    await page.getByLabel("Product", { exact: true }).fill("Stehlampe");
    await page.getByLabel("You paid").fill("89,90");
    await page.getByText("Add more").click();
    await expect(page.getByLabel("Category").locator("option:checked")).toHaveText("Home");
    await page.getByRole("button", { name: "Add order" }).last().click();
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  });
  await test.step("the shop's own rule replaces the estimate", async () => {
    await page.getByRole("button", { name: "Shop rules" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Website").fill("not a site");
    await dialog.getByLabel("Days to return").fill("20");
    await dialog.getByRole("button", { name: "Save shop" }).click();
    await expect(dialog.getByLabel("Website")).toHaveAttribute("aria-invalid", "true");
    await dialog.getByLabel("Website").fill("https://Lampenladen.example/");
    await expectAccessible(page);
    await dialog.getByRole("button", { name: "Save shop" }).click();
    await expect(page.getByText(/rule you saved: Lampenladen allows 20 days/)).toBeVisible();
    await expect(page.getByRole("link", { name: "lampenladen.example" })).toBeVisible();
  });
  await test.step("one email arrives, links to the order and is not repeated", async () => {
    await page.goto("/settings");
    await page.getByLabel(/Email me before a return window ends/).check();
    await expect(page.getByText("Email reminders are on")).toBeVisible();
    expect((await request.get("/api/jobs/reminders", { headers: JOB })).status()).toBe(200);
    expect((await request.get("/api/jobs/reminders", { headers: JOB })).status()).toBe(200);
    const inbox = async () =>
      (await (await request.get(`http://127.0.0.1:54324/api/v1/search?query=to:${email}`)).json()).messages as {
        ID: string;
        Subject: string;
      }[];
    const about = (await inbox()).filter((m) => m.Subject.includes("Stehlampe"));
    expect(about).toHaveLength(1);
    const mail = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${about[0].ID}`)).json();
    expect(mail.Text).toMatch(/\/orders\/[0-9a-f-]{36}/);
    const stop = /Stop these emails: (\S+)/.exec(mail.Text)![1];

    // Works without being signed in, and only after a click.
    await page.context().clearCookies();
    await page.goto(stop);
    await expectAccessible(page);
    await page.getByRole("button", { name: "Stop reminders" }).click();
    await expect(page.getByRole("heading", { name: "Reminders are off" })).toBeVisible();
  });
});

test("a period from the shop's own page shows its source, its exceptions and an announced extension", async ({
  page,
}) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Nike");
  // Fixed dates: the extension belongs to orders from November and December 2026.
  await page.getByText("Another day").click();
  await page.getByLabel("Delivered on").fill("2026-11-13");
  // Nike extended returns for orders of these weeks, so the form asks for the order date without a detour.
  await page.getByLabel("Ordered on").fill("2026-11-10");
  await page.getByLabel("Product", { exact: true }).fill("Running shoes");
  await page.getByLabel("You paid").fill("99,90");
  await page.getByRole("button", { name: "Add order" }).last().click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  const details = page.getByRole("complementary", { name: "Details" });
  await expect(details).toContainText(/(Until|Ended) 12 Jan( 2027)? \(estimated\)/);
  // Where the deadline comes from stands with the answer to "What can I do now?".
  const answer = page.getByRole("region", { name: "What can I do now?" });
  await expect(answer).toContainText("Nike allows 60 days for orders from 1 Nov 2026 to 31 Dec 2026.");
  await expect(answer).toContainText("Personalised items are excluded.");
  await expect(answer.getByRole("link", { name: "shop's own page" })).toHaveAttribute(
    "href",
    /^https:\/\/www\.nike\.com\//,
  );
  await expectAccessible(page);
});

test("the reminder job and a forged unsubscribe link are refused", async ({ page, request }) => {
  expect((await request.get("/api/jobs/reminders")).status()).toBe(401);
  expect((await request.get("/api/jobs/reminders", { headers: { Authorization: "Bearer guess" } })).status()).toBe(401);
  const forged = `u=${crypto.randomUUID()}&t=abc`;
  expect((await request.post(`/api/reminders/unsubscribe?${forged}`)).status()).toBe(400);
  await page.goto(`/unsubscribe?${forged}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This link does not work");
});

test.describe("sample account", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("search from anywhere with the keyboard", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/returns");
    await page.keyboard.press("Control+k");
    const input = page.getByRole("combobox", { name: /Search orders/ });
    await expect(input).toBeFocused();
    await input.fill("shelf");
    await expect(page.getByRole("option", { name: /Wall shelf/ })).toHaveAttribute("aria-selected", "true");
    await expectAccessible(page);
    await page.keyboard.press("Enter");
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.keyboard.press("Control+k");
    await input.fill("sample invoice");
    await expect(page.getByRole("option", { name: /Sample invoice/ })).toBeVisible();
    await input.fill("zzzz");
    await expect(page.getByText('Nothing saved matches "zzzz".')).toBeVisible();
    await input.fill("sett");
    await page.getByRole("option", { name: "Settings" }).click();
    await page.waitForURL("**/settings");
    expect(errors).toEqual([]);
  });

  test("the line of an order travels to its page", async ({ page }) => {
    await page.addInitScript(() => {
      const start = document.startViewTransition.bind(document);
      document.startViewTransition = ((options) => {
        const transition = start(options as ViewTransitionUpdateCallback);
        void transition.ready.then(() => {
          for (const a of document.getAnimations()) {
            const part = (a.effect as KeyframeEffect).pseudoElement;
            if (part?.includes("lifeline")) document.documentElement.dataset.moved = part;
          }
        });
        return transition;
      }) as typeof document.startViewTransition;
    });
    await page.goto("/orders");
    await page.locator('main a[href^="/orders/"]:not([href$="/new"])').first().click();
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
    await expect(page.locator("html")).toHaveAttribute("data-moved", /view-transition-group\(lifeline-/);
  });
});
