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

  test("shows real photos, marked as samples, and what is open first", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/orders");
    const shirt = tile(page, "T-shirt, black and 1 more");
    const photo = shirt.getByRole("img", { name: "Sample photo of T-shirt, black" });
    await expect(photo).toBeVisible();
    expect(await photo.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBe(1200);
    await expect(shirt.getByRole("img", { name: "Sample photo of Running socks, 3 pairs" })).toBeVisible();
    await expect(shirt).toContainText("Zalando");
    await expect(page.getByRole("img", { name: "No photo yet" })).toHaveCount(0);
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText([
      /^Return or refund open/,
      /^Still to come/,
      /^Done/,
    ]);
    await expect(page.getByRole("link", { name: "CC BY 4.0" })).toBeVisible();
    await page.goto("/orders?status=delivered");
    await expect(page.getByRole("heading", { name: /^Still to come/ })).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("copies the order number without opening the order", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/orders?view=list");
    await page.getByRole("button", { name: /SAMPLE-1005/ }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe("SAMPLE-1005");
    await expect(page).toHaveURL(/\/orders\?view=list$/);
  });

  test("opens the invoice right from the list", async ({ page }) => {
    await page.goto("/orders?view=list");
    const link = page.getByRole("row", { name: /Wireless headphones/ }).getByRole("link", { name: "Open" });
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
    await expect(page.getByRole("row").nth(1)).toContainText("Notebook, black");
    await expect(page.getByRole("row").last()).toContainText("Wireless headphones");
    await expectAccessible(page);
  });

  test("an order shows everything at a glance and leads on", async ({ page }) => {
    await open(page, "T-shirt, black and 1 more");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("T-shirt, black and 1 more");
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
    const link = page.getByRole("main").getByRole("link", { name: "Notebook, black" });
    await link.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Notebook, black");
    await page.goBack();
    await expect(link).toBeVisible();
  });

  test("fits narrow phones", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const path of ["/orders", "/orders?view=list"]) {
      await page.goto(path);
      await expect(page.getByText("7 orders")).toBeVisible();
      await expectNoOverflow(page);
    }
    await open(page, "T-shirt, black and 1 more");
    await expectNoOverflow(page);
  });
});

test("an own photo takes its place, and only its owner sees it", async ({ page, browser }) => {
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

test("a picture copied from a shop is pasted and framed like the others", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Laden");
  await page.getByText("Today", { exact: true }).click();
  await page.getByRole("textbox", { name: "Product" }).fill("Tall vase");
  await page.getByLabel("You paid").fill("12");
  await page.getByRole("main").getByRole("button", { name: "Add order" }).click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Add photo" }).click();
  const dialog = page.getByRole("dialog");

  await page.evaluate(() => navigator.clipboard.writeText("Tall vase"));
  await page.keyboard.press("ControlOrMeta+V");
  await expect(dialog.getByText("There is no picture and no link in the clipboard.")).toBeVisible();

  await page.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 600, height: 900 });
    const pen = c.getContext("2d")!;
    pen.fillStyle = "white";
    pen.fillRect(0, 0, 600, 900);
    pen.fillStyle = "#a02020";
    pen.fillRect(250, 20, 100, 860);
    const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  });
  await page.keyboard.press("ControlOrMeta+V");
  const photo = page.getByRole("main").getByRole("img", { name: "Your photo of Tall vase" }).first();
  await expect(photo).toBeVisible();
  // The whole vase is in the frame, on the pale ground.
  const seen = await photo.evaluate(async (i: HTMLImageElement) => {
    await i.decode();
    const c = Object.assign(document.createElement("canvas"), { width: i.naturalWidth, height: i.naturalHeight });
    const pen = c.getContext("2d")!;
    pen.drawImage(i, 0, 0);
    const at = (x: number, y: number) => pen.getImageData(x, y, 1, 1).data[0]!;
    return { size: [c.width, c.height], corner: at(5, 5), above: at(600, 40), top: at(600, 100), foot: at(600, 800) };
  });
  expect(seen.size).toEqual([1200, 900]);
  expect(seen.corner).toBeGreaterThan(236);
  expect(seen.above).toBeGreaterThan(236);
  expect(seen.top).toBeLessThan(190);
  expect(seen.foot).toBeLessThan(190);
});

test("a link to a shop's page is taken, and one into a private network is refused", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Laden");
  await page.getByText("Today", { exact: true }).click();
  await page.getByRole("textbox", { name: "Product" }).fill("Tall vase");
  await page.getByLabel("You paid").fill("12");
  await page.getByRole("main").getByRole("button", { name: "Add order" }).click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Add photo" }).click();
  const dialog = page.getByRole("dialog");
  const refused = dialog.getByText("This is not a link to a shop's page.");

  // Loading from a real shop is not tried here: the tests must not depend on foreign pages.
  for (const inside of ["https://127.0.0.1/", "https://localhost/", "https://169.254.169.254/latest/meta-data/"]) {
    await dialog.getByLabel("Link to the product").fill(inside);
    await dialog.getByRole("button", { name: "Load photo" }).click();
    await expect(refused).toBeVisible();
    await dialog.getByLabel("Link to the product").fill("https://x.y");
    await dialog.getByRole("button", { name: "Paste picture" }).focus();
  }
  // A copied link works without the field as well.
  await page.evaluate(() => navigator.clipboard.writeText("https://10.0.0.1/vase"));
  await page.keyboard.press("ControlOrMeta+V");
  await expect(refused).toBeVisible();
  await page.evaluate(() => navigator.clipboard.writeText("just words"));
  await page.keyboard.press("ControlOrMeta+V");
  await expect(dialog.getByText("There is no picture and no link in the clipboard.")).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  }
});
