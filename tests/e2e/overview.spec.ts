import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoOverflow, newAccount, SAMPLE_STATE, speak } from "./support";

/** A new account with the sample purchases, for tests that change them. */
async function sampleAccount(page: Page) {
  await newAccount(page);
  await page.goto("/overview");
  await page.getByRole("button", { name: "Try with sample data" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("is still missing.");
}

test("a new account sees what a purchase will look like", async ({ page, context }) => {
  await newAccount(page);
  await speak(context, "de");
  await page.goto("/overview");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Trag etwas ein, das du vielleicht zurückschickst.");
  await expect(page.getByRole("list", { name: "So sieht das dann aus" })).toContainText("geschätzt");
  await expectAccessible(page);
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
  }
});

test("the first sentence is what needs doing, and changes once it is done", async ({ page }) => {
  await sampleAccount(page);
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toContainText("89,90 € from About You is still missing.");
  const rows = page.getByRole("region", { name: "What ends when" }).getByRole("listitem");
  await expect(rows.first()).toContainText("Money expected since");
  await expect(rows.first()).toContainText("estimated");

  await page.getByRole("button", { name: "Money arrived" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(heading).not.toContainText("is still missing.");
  await expect(heading).toBeFocused();
  await expect(rows.filter({ hasText: "Rain jacket" })).toHaveCount(0);
});

test("a sentence that was put away is not followed by a false all-clear", async ({ page }) => {
  await sampleAccount(page);
  const heading = page.getByRole("heading", { level: 1 });
  for (const gone of ["is still missing.", "return windows"]) {
    await page.getByRole("button", { name: /^Hide:/ }).click();
    await expect(heading).not.toContainText(gone);
  }
  await expect(heading).toContainText("Nothing else is due today.");
});

test("a row opens the order, and the keyboard goes on inside the page", async ({ page }) => {
  await sampleAccount(page);
  await page
    .getByRole("region", { name: "What ends when" })
    .getByRole("link", { name: /Linen shirt/ })
    .focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("list", { name: "Timeline of this purchase" })).toContainText("3 days left");
  await expect(page.locator("#main")).toBeFocused();
});

test.describe("the list of orders", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("takes a date typed digit by digit", async ({ page }) => {
    await page.goto("/orders");
    await page.getByRole("button", { name: "Filters" }).click();
    const from = page.getByLabel("Ordered from");
    await from.focus();
    // The same number for day and month, so the order of the parts does not matter.
    await from.pressSequentially("09092026");
    await expect(from).toHaveValue("2026-09-09");
    await page.waitForURL(/from=2026-09-09/);
    await expect(from).toHaveValue("2026-09-09");
  });

  test("keeps both of two quick choices, and forgets the word when the menu entry is used", async ({ page }) => {
    await page.goto("/orders");
    const box = page.getByRole("searchbox", { name: "Search orders" });
    await box.fill("zal");
    await page.getByRole("button", { name: "Delivered" }).click();
    await expect(page).toHaveURL(/(?=.*q=zal)(?=.*status=delivered)/);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Orders" }).click();
    await expect(page).toHaveURL(/\/orders$/);
    await expect(box).toHaveValue("");
  });

  test("goes to the first page when an address points behind the end", async ({ page }) => {
    await page.goto("/orders?page=99");
    await expect(page).toHaveURL(/page=1/);
    await expect(page.getByRole("status").first()).toContainText("7 orders");
  });

  test("says once per page that the purchases are not real", async ({ page }) => {
    for (const path of ["/overview", "/orders", "/returns", "/tracking", "/spending"]) {
      await page.goto(path);
      await expect(page.getByText("Sample data. None of these purchases are real.")).toHaveCount(1);
      await expect(page.getByText("Sample", { exact: true })).toHaveCount(0);
    }
  });
});

test("nothing that was typed stays on the device after logging out", async ({ page }) => {
  await newAccount(page);
  await page.goto("/orders/new");
  await page.getByLabel("Shop").fill("Geheimer Laden");
  const draft = () => page.evaluate(() => localStorage.getItem("ownly-order-draft"));
  await expect.poll(draft).toContain("Geheimer Laden");
  await page.getByRole("button", { name: /example\.com/ }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.waitForURL("**/login");
  expect(await draft()).toBeNull();
});

for (const [width, height] of [
  [390, 844],
  [320, 480],
] as const)
  test(`the bar at the bottom never covers the focused field at ${width} x ${height}`, async ({ page }) => {
    await newAccount(page);
    await page.setViewportSize({ width, height });
    for (const path of ["/orders/new", "/spending", "/settings"]) {
      await page.goto(path);
      await page.locator("#main").focus();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press("Tab");
        const covered = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || !document.getElementById("main")?.contains(el)) return null;
          const { x, y, width, height } = el.getBoundingClientRect();
          // "Not entirely hidden": at least one of the four corners or the middle can be seen.
          const spots = [
            [x + 3, y + 3],
            [x + width - 3, y + 3],
            [x + width / 2, y + height / 2],
            [x + 3, y + height - 3],
          ] as const;
          const seen = spots.some(([a, b]) => {
            const top = document.elementFromPoint(a, b);
            return top !== null && (el.contains(top) || top.contains(el));
          });
          return seen
            ? null
            : `${el.tagName} ${el.getAttribute("name") ?? el.getAttribute("aria-label") ?? el.textContent}`;
        });
        expect(covered, path).toBeNull();
      }
    }
  });
