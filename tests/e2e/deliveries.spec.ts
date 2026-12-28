import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, SAMPLE_STATE, signUp, watchErrors } from "./support";

const photo = (page: Page) => page.locator("[data-scene]");

test.describe("with sample data", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("the next delivery fills the window, another one is a click away", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/tracking");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Expected on/);
    await expect(page.getByText("The photo shows the saved status, not a live position.")).toBeVisible();
    await expect(page.getByText("Delivery date: estimated")).toBeVisible();
    const height = (await photo(page).boundingBox())!.height;
    expect(height).toBeGreaterThan(page.viewportSize()!.height * 0.85);

    await page.getByRole("link", { name: /Rain jacket/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Arrived on/);
    await expect(photo(page)).toHaveAttribute("data-scene", "door");
    await expect(page.getByText("Delivery date: confirmed")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open order" })).toHaveAttribute("href", /^\/orders\/.+/);
    expect(errors).toEqual([]);
  });

  test("an unknown parcel in the address shows the next delivery", async ({ page }) => {
    await page.goto("/tracking?parcel=00000000-0000-0000-0000-000000000000");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Expected on/);
  });

  test("the lorry drives by itself, can be stopped, and stands with reduced motion", async ({ page }) => {
    await page.goto("/tracking");
    const moving = () =>
      photo(page).evaluate((el) =>
        el
          .getAnimations({ subtree: true })
          .some((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity),
      );
    await expect.poll(moving).toBe(true);
    await page.getByRole("button", { name: "Stop the picture" }).click();
    await expect.poll(moving).toBe(false);
    await expect(page.getByRole("button", { name: "Let the picture move" })).toBeVisible();

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(page.locator("[data-part=vehicle]")).toBeVisible();
    expect(await moving()).toBe(false);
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

test("a new status brings its own photo and is written into the history", async ({ page }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Look around first").click();
  await page.getByRole("button", { name: "Load sample data" }).click();
  await page.waitForURL("**/overview");
  await page.goto("/tracking");
  await page.getByLabel(/^Status of the/).selectOption({ label: "Ready for pickup" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ready for you to pick up" })).toBeVisible();
  await expect(photo(page)).toHaveAttribute("data-scene", "lockers");
  await expect(page.getByText("entered by you")).toBeVisible();
});

test("without orders the page says what to do", async ({ page }) => {
  await newAccount(page);
  await page.goto("/tracking");
  await expect(page.getByText("Nothing is on its way")).toBeVisible();
  await expect(photo(page)).toHaveCount(0);
});
