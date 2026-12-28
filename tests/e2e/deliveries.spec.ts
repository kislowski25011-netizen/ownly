import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, SAMPLE_STATE, signUp, watchErrors } from "./support";

const place = (page: Page) =>
  page.locator("[data-part=van]").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
const arrived = (page: Page) =>
  expect(page.locator("[data-van]")).toHaveAttribute("data-van", "there", { timeout: 12_000 });

test.describe("with sample data", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("a parcel is chosen, and everything about it is written below the street", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/tracking");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("2 orders have not arrived yet.");
    await expect(page.getByText("The van shows the saved status, not a live position.")).toBeVisible();
    await expect(page.getByText("Delivery date: estimated")).toBeVisible();
    await arrived(page);
    const before = await place(page);

    await page.getByRole("radio", { name: /Rain jacket/ }).check();
    await expect(page.getByText("Delivery date: confirmed")).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Arrived on/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Open order" })).toHaveAttribute("href", /^\/orders\/.+/);
    await arrived(page);
    expect(await place(page)).toBeGreaterThan(before + 300);
    expect(errors).toEqual([]);
  });

  test("the van can be pulled back and drives home when let go", async ({ page }) => {
    await page.goto("/tracking");
    await arrived(page);
    // The picture still glides for a moment after the van has stopped.
    await page.waitForTimeout(1200);
    const home = await place(page);
    const box = (await page.locator("[data-part=body]").boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.4 - 200, box.y + box.height * 0.6, { steps: 8 });
    await expect.poll(() => place(page)).toBeLessThan(home - 80);
    await page.mouse.up();
    await expect.poll(async () => Math.abs((await place(page)) - home)).toBeLessThan(2);
  });

  test("with reduced motion the van stands where it belongs", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/tracking");
    await arrived(page);
    await expect(page.getByRole("button", { name: "Watch the whole way" })).toBeHidden();
    const before = await place(page);
    await page.getByRole("radio", { name: /Rain jacket/ }).check();
    await expect.poll(() => place(page)).toBeGreaterThan(before + 300);
  });

  for (const colorScheme of ["light", "dark"] as const)
    test(`is accessible and fits a small phone, ${colorScheme}`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("theme", value), colorScheme);
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/tracking");
      await expectAccessible(page);
      await page.setViewportSize({ width: 320, height: 700 });
      await expectNoOverflow(page);
      await expectAccessible(page);
    });
});

test("a new status sends the van on and is written into the history", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Look around first").click();
  await page.getByRole("button", { name: "Load sample data" }).click();
  await page.waitForURL("**/overview");
  await page.goto("/tracking");
  await arrived(page);
  const before = await place(page);
  await page.getByLabel(/^Status of the/).selectOption({ label: "Ready for pickup" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ready for you to pick up" })).toBeVisible();
  await expect(page.getByText("entered by you")).toBeVisible();
  await expect.poll(() => place(page), { timeout: 12_000 }).toBeGreaterThan(before + 600);
});

test("without orders the page says what to do", async ({ page }) => {
  await newAccount(page);
  await page.goto("/tracking");
  await expect(page.getByText("Nothing is on its way")).toBeVisible();
  await expect(page.locator("[data-part=van]")).toHaveCount(0);
});
