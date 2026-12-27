import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, SAMPLE_STATE, speak, watchErrors } from "./support";

const PUBLIC = [
  "/",
  "/rueckgabefrist",
  "/rueckgabefrist?shop=ikea&delivered=2026-12-20",
  "/rueckgabefrist/mediamarkt",
  "/privacy",
  "/impressum",
  "/kontakt",
  "/login",
  "/signup",
  "/forgot-password",
  "/unsubscribe",
  "/no-such-page",
];
const APP = [
  "/overview",
  "/orders",
  "/orders?q=nothing-matches",
  "/orders/new",
  "/tracking",
  "/returns",
  "/documents",
  "/spending",
  "/assistant",
  "/settings",
  "/orders/not-an-id",
];
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];

/** Detail pages have generated addresses, so they are found the way a person finds them. */
async function details(page: Page) {
  const found: string[] = [];
  for (const list of ["/orders", "/returns", "/documents"]) {
    await page.goto(list);
    const href = await page.locator(`main a[href^="${list}/"]:not([href$="/new"])`).first().getAttribute("href");
    found.push(href!);
    if (list === "/orders")
      found.push(
        `${href}/edit`,
        `${href}/return`,
        `${href}/help`,
        ...["broken", "missing", "money"].map((about) => `${href}/help?about=${about}`),
      );
  }
  return found;
}

for (const group of ["public", "app"] as const) {
  test.describe(group, () => {
    if (group === "app") test.use({ storageState: SAMPLE_STATE });
    const all = async (page: Page) => (group === "public" ? PUBLIC : [...APP, ...(await details(page))]);

    for (const colorScheme of ["light", "dark"] as const) {
      test(`${group} pages are accessible in ${colorScheme} mode`, async ({ browser, storageState }) => {
        test.setTimeout(90_000);
        const context = await browser.newContext({ colorScheme, storageState });
        // Light is the standard, also on a dark device. Whoever chooses "System" gets the colours of the device.
        await context.addInitScript(() => {
          if (window === window.top) localStorage.setItem("theme", "system");
        });
        const page = await context.newPage();
        const errors = watchErrors(page);
        for (const path of await all(page))
          await test.step(path, async () => {
            await page.goto(path);
            await expect(page.locator("h1").first()).toBeVisible();
            await expect(page.locator("html")).toHaveCSS("color-scheme", "light dark");
            await expectAccessible(page);
          });
        // A 404 is logged by the browser for the pages that are meant to be missing.
        expect(errors.filter((e) => !e.includes("404"))).toEqual([]);
      });
    }

    // German words are longer, so both languages are measured.
    for (const language of ["en", "de"] as const)
      test(`${group} pages fit every width in ${language}`, async ({ page, context }) => {
        test.setTimeout(90_000);
        await speak(context, language);
        for (const path of await all(page))
          await test.step(path, async () => {
            await page.goto(path);
            await expect(page.locator("html")).toHaveAttribute("lang", language);
            await expect(page.locator("h1").first()).toBeVisible();
            for (const width of WIDTHS) {
              await page.setViewportSize({ width, height: 850 });
              await expectNoOverflow(page);
            }
            if (language === "de") await expectAccessible(page);
          });
      });
  });
}

test.describe("phone", () => {
  test.use({ storageState: SAMPLE_STATE, viewport: { width: 390, height: 844 }, hasTouch: true });
  test("every area is reachable from the bottom bar", async ({ page }) => {
    await page.goto("/overview");
    const bar = page.getByRole("navigation", { name: "Main" });
    await bar.getByRole("link", { name: "Orders" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
    await bar.getByRole("button", { name: "Add" }).click();
    await expectAccessible(page);
    await page
      .getByRole("dialog")
      .getByRole("link", { name: /^Order/ })
      .click();
    await page.waitForURL("**/orders/new");
    // The form has its own bar at this place, and its way back.
    await expect(bar).toBeHidden();
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.waitForURL("**/orders");
    for (const [name, url] of [
      ["Deliveries", "tracking"],
      ["Documents", "documents"],
      ["Spending", "spending"],
      ["Ask OWNLY AI", "assistant"],
      ["Settings", "settings"],
    ]) {
      await bar.getByRole("button", { name: "More" }).click();
      await page.getByRole("dialog").getByRole("link", { name }).click();
      await page.waitForURL(`**/${url}`);
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
  });
  test("touch targets are large enough", async ({ page }) => {
    for (const path of ["/overview", "/orders", "/returns", "/spending"]) {
      await page.goto(path);
      const small = await page.locator("nav a:visible, nav button:visible, main button:visible").evaluateAll((els) =>
        els
          .map((e) => ({ text: e.textContent || e.getAttribute("aria-label"), box: e.getBoundingClientRect() }))
          .filter(({ box }) => box.width < 24 || box.height < 24)
          .map(({ text }) => text),
      );
      expect(small, path).toEqual([]);
    }
  });
});

test("reduced motion switches animations off", async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.goto("/");
  expect(
    await page.evaluate(
      () =>
        document.getAnimations().filter((a) => a.playState === "running" && Number(a.effect?.getTiming().duration) > 50)
          .length,
    ),
  ).toBe(0);
});
