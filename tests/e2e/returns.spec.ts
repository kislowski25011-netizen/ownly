import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, SAMPLE_STATE, watchErrors } from "./support";

const glass = (page: Page) => page.locator("[data-kind=glass]");
const answer = (page: Page) => page.getByRole("heading", { level: 1 });

// Around the holidays shops extend their periods, so which sample is due first depends on the day of the test.
const URGENT = /^You can (still )?(only )?return this/;
const LEFT = /^(Only today|\d+ days? left)$/;

test.use({ storageState: SAMPLE_STATE });

test("the most urgent one fills the window, with the source of its date", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/returns");
  await expect(answer(page)).toHaveText(URGENT);
  expect((await glass(page).boundingBox())!.height).toBeGreaterThan(page.viewportSize()!.height * 0.85);
  await expect(page.getByText(LEFT).first()).toBeVisible();
  await expect(page.getByText("Voluntary return of the shop, date estimated")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Where the date comes from" })).toBeVisible();
  await expect(page.getByText(/not legal advice/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a return that was sent is not called refunded, a refunded one is", async ({ page }) => {
  await page.goto("/returns");
  await page
    .getByRole("main")
    .getByRole("link", { name: /Rain jacket/ })
    .first()
    .click();
  await expect(answer(page)).toHaveText(/still missing\.$/);
  await expect(page.getByRole("button", { name: "Write to the shop" })).toBeVisible();

  await page.goto("/returns");
  await page
    .getByRole("main")
    .getByRole("link", { name: /Trail running shoes/ })
    .first()
    .click();
  await expect(answer(page)).toHaveText(/^129,99.€ arrived/);
  await expect(page.getByRole("button", { name: "Write to the shop" })).toHaveCount(0);
});

test("an unknown order in the address shows the most urgent one", async ({ page }) => {
  await page.goto("/returns?order=00000000-0000-0000-0000-000000000000");
  await expect(answer(page)).toHaveText(URGENT);
});

test("the sand runs by itself, can be stopped, and stands with reduced motion", async ({ page }) => {
  await page.goto("/returns");
  const moving = () =>
    glass(page).evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity),
    );
  await expect.poll(moving).toBe(true);
  await page.getByRole("button", { name: "Stop the picture" }).click();
  await expect.poll(moving).toBe(false);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(page.getByText(LEFT).first()).toBeVisible();
  expect(await moving()).toBe(false);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`is accessible and fits a small phone, ${colorScheme}`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("theme", value), colorScheme);
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/returns");
    await expectAccessible(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await expectNoOverflow(page);
    await expectAccessible(page);
  });
