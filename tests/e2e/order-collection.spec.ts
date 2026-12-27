import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, SAMPLE_STATE, watchErrors } from "./support";

const tile = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("link", { name }) });
const open = async (page: Page, name: string) => {
  await page.goto("/orders");
  await page.getByRole("main").getByRole("link", { name }).click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
};

test.describe("the collection of orders", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("shows what was bought first, and says that a model is no photo", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/orders");
    const shirt = tile(page, "Linen shirt, white and 1 more");
    await expect(shirt.getByRole("img", { name: /No photo yet\. A white model of a shirt/ })).toBeVisible();
    await expect(shirt).toContainText("2 products");
    await expect(shirt).toContainText("Zalando");
    await expect(shirt).toContainText("SAMPLE-1001");
    await expect(page.getByText("White models stand for products without a photo.")).toBeVisible();
    // The turn ends in the still, and nothing of it stays behind.
    await expect(shirt.locator(".strip")).toHaveCount(0, { timeout: 8000 });
    expect(errors).toEqual([]);
  });

  test("copies the order number without opening the order", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/orders");
    await tile(page, "Cookbook")
      .getByRole("button", { name: /SAMPLE-1005/ })
      .click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("SAMPLE-1005");
    await expect(page).toHaveURL(/\/orders$/);
  });

  test("opens the invoice right from the list", async ({ page }) => {
    await page.goto("/orders");
    const link = tile(page, "Wireless headphones").getByRole("link", { name: "Invoice" });
    const file = await page.request.get((await link.getAttribute("href"))!);
    expect(file.headers()["content-type"]).toContain("pdf");
  });

  test("the list view keeps the filters, sorts by amount and stays in the address", async ({ page }) => {
    await page.goto("/orders?status=delivered");
    await page.getByRole("navigation", { name: "View" }).getByRole("link", { name: "List" }).click();
    await expect(page).toHaveURL(/(?=.*status=delivered)(?=.*view=list)/);
    await page.goto("/orders?view=list");
    await page.getByLabel("Sort").selectOption({ label: "Lowest price first" });
    await expect(page).toHaveURL(/(?=.*sort=lowest)(?=.*view=list)/);
    await expect(page.getByRole("row").nth(1)).toContainText("Cookbook");
    await expect(page.getByRole("row").last()).toContainText("Wireless headphones");
    await expectAccessible(page);
  });

  test("an order shows everything at a glance and leads on", async ({ page }) => {
    await open(page, "Linen shirt, white and 1 more");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Linen shirt, white and 1 more");
    const main = page.getByRole("main");
    for (const text of [
      "SAMPLE-1001",
      "Last change",
      "Not saved yet",
      "There is no return for this order.",
      "You paid",
    ])
      await expect(main.getByText(text).first()).toBeVisible();
    await page.getByRole("link", { name: "Add tracking number" }).click();
    await expect(page).toHaveURL(/#delivery$/);
    await expect(page.locator("#delivery")).toBeInViewport();
    await page.getByRole("link", { name: "Return information" }).click();
    await expect(page.locator("#return-window")).toBeInViewport();
  });

  test("the order opens with the keyboard and the list comes back", async ({ page }) => {
    await page.goto("/orders");
    const link = page.getByRole("main").getByRole("link", { name: "Cookbook" });
    await link.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cookbook");
    await page.goBack();
    await expect(link).toBeVisible();
  });

  test("a model further down turns even when someone scrolls there late", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto("/orders");
    const model = tile(page, "Hand blender").locator(".turn");
    await page.waitForTimeout(3000);
    await expect(model.locator(".still")).toHaveCSS("opacity", "0");
    await model.scrollIntoViewIfNeeded();
    await expect(model).toHaveAttribute("data-state", "play");
    await expect(model).toHaveAttribute("data-state", "done", { timeout: 5000 });
    await expect(model.locator(".still")).toHaveCSS("opacity", "1");
  });

  test("stands still when less motion is wanted", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const turns: string[] = [];
    page.on("request", (r) => r.url().includes("-turn.webp") && turns.push(r.url()));
    await page.goto("/orders");
    const shirt = tile(page, "Linen shirt, white and 1 more");
    await expect(shirt.getByRole("img")).toBeVisible();
    await expect(shirt.locator(".strip")).toHaveCount(0);
    expect(turns).toEqual([]);
  });

  test("fits narrow phones", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ["/orders", "/orders?view=list"]) {
      await page.goto(path);
      await expect(page.getByText("7 orders")).toBeVisible();
      await expectNoOverflow(page);
    }
    await open(page, "Linen shirt, white and 1 more");
    await expectNoOverflow(page);
  });
});

test("an own photo takes the place of the model, and only its owner sees it", async ({ page, browser }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Laden");
  await page.getByText("Today", { exact: true }).click();
  await page.getByRole("textbox", { name: "Product" }).fill("Espresso cup");
  await page.getByLabel("You paid").fill("12");
  await page.getByRole("main").getByRole("button", { name: "Add order" }).click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Add photo" }).click();
  const png = await page.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), { width: 1800, height: 1200 });
    const pen = c.getContext("2d")!;
    pen.fillStyle = "#2f7d5b";
    pen.fillRect(0, 0, 1800, 1200);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  const choose = page.getByRole("dialog").locator('input[type="file"]');
  await choose.setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("no picture") });
  await expect(page.getByRole("dialog").getByText("This picture can't be opened.")).toBeVisible();
  await choose.setInputFiles({ name: "cup.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  const photo = page.getByRole("main").getByRole("img", { name: "Your photo of Espresso cup" }).first();
  await expect(photo).toBeVisible();
  const src = (await photo.getAttribute("src"))!;
  expect((await page.request.get(src)).headers()["content-type"]).toBe("image/jpeg");
  expect(await photo.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1400);

  const stranger = await browser.newContext({ storageState: SAMPLE_STATE });
  expect((await stranger.request.get(src)).status()).toBe(404);
  await stranger.close();

  await page.goto("/orders");
  await expect(page.getByRole("img", { name: "Your photo of Espresso cup" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Espresso cup" }).click();
  await page.getByRole("button", { name: "Change photo" }).click();
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("img", { name: /No photo yet/ })
      .first(),
  ).toBeVisible();
  expect((await page.request.get(src, { headers: { "Cache-Control": "no-cache" } })).status()).toBe(404);
});
