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

test("a row opens its purchase, Escape goes back, and the button leads to the order", async ({ page }) => {
  await sampleAccount(page);
  const row = page.getByRole("region", { name: "What ends when" }).getByRole("button", { name: /Linen shirt/ });
  await row.focus();
  await page.keyboard.press("Enter");
  const title = page.getByRole("heading", { level: 2, name: /Linen shirt/ });
  await expect(title).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(row).toBeFocused();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Next purchase" }).click();
  await expect(title).toHaveCount(0);
  await page.getByRole("button", { name: "Previous purchase" }).click();
  await expect(title).toBeVisible();
  await page.getByRole("link", { name: "Open order" }).focus();
  await page.keyboard.press("Enter");
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("list", { name: "Timeline of this purchase" })).toContainText("3 days left");
  await expect(page.locator("#main")).toBeFocused();
});

test.describe("the five views", () => {
  test.use({ storageState: SAMPLE_STATE });
  const VIEWS = ["next", "deliveries", "money", "spending", "documents"];

  test("the arrow keys go through them, and the address keeps the choice", async ({ page }) => {
    await page.goto("/overview");
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    await tabs.first().focus();
    for (const [i, view] of VIEWS.entries()) {
      await expect(tabs.nth(i)).toBeFocused();
      await expect(tabs.nth(i)).toHaveAttribute("aria-selected", "true");
      if (i) await expect(page).toHaveURL(new RegExp(`view=${view}$`));
      await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
      await page.keyboard.press("ArrowRight");
    }
    await page.goto("/overview?view=money");
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await page.goto("/overview?view=nonsense");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  });

  test("the period changes the sum and the list", async ({ page }) => {
    await page.goto("/overview?view=spending");
    const heading = page.getByRole("heading", { level: 1 });
    const month = await heading.textContent();
    await page.getByRole("button", { name: "12 months" }).click();
    await expect(heading).toContainText("in 12 months");
    await expect(heading).not.toHaveText(month!);
    await expect(page.getByRole("region", { name: "Spending" })).toContainText("Wireless headphones");
  });

  test("time moved ahead says what ends, and comes back", async ({ page }) => {
    await page.goto("/overview");
    const time = page.getByRole("slider", { name: "Pull the time ahead" });
    await time.focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("main")).toContainText("2 return windows end");
    await expect(page.getByRole("button", { name: /Linen shirt/ })).toContainText("Return window over");
    await page.getByRole("button", { name: "Back to today" }).click();
    await expect(time).toHaveValue("0");
    await expect(page.getByRole("button", { name: /Linen shirt/ })).toContainText("Return by");
  });

  test("a press on a parcel opens it", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/overview?view=documents");
    const canvas = page.locator("canvas[data-ready]");
    await expect(canvas).toBeVisible();
    const sign = page.locator(".stage-sign", { hasText: "Invoice saved" });
    await expect(sign).toHaveCSS("opacity", "1");
    const { x, y } = (await sign.boundingBox())!;
    await page.mouse.click(x, y - 60);
    await expect(page.getByRole("heading", { level: 2, name: "Wireless headphones" })).toBeVisible();
  });

  test("on a computer nothing scrolls but the list", async ({ page }) => {
    for (const [width, height] of [
      [1280, 720],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const view of VIEWS) {
        await page.goto(`/overview?view=${view}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
        expect(over, `${view} at ${width}`).toBeLessThanOrEqual(0);
      }
    }
  });

  for (const theme of ["light", "dark"] as const)
    test(`every view is accessible and fits in ${theme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      for (const view of VIEWS) {
        await page.setViewportSize({ width: 1280, height: 860 });
        await page.goto(`/overview?view=${view}`);
        await expect(page.locator("canvas[data-ready]")).toBeVisible();
        await expectAccessible(page);
        for (const width of [320, 390, 768, 1024]) {
          await page.setViewportSize({ width, height: 800 });
          await expectNoOverflow(page);
        }
      }
      await page.locator("[data-row]").first().click();
      await expectAccessible(page);
    });

  test("everything works without 3D", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind.startsWith("webgl") ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
      } as typeof real;
    });
    await page.goto("/overview");
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.getByRole("slider")).toHaveCount(0);
    await expectAccessible(page);
    await expectNoOverflow(page);
    await page.getByRole("tab", { name: /Spending/ }).click();
    await page.getByRole("button", { name: "12 months" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("in 12 months");
    await page.locator("[data-row]").first().click();
    await expect(page.getByRole("link", { name: "Open order" })).toBeVisible();
    expect(errors).toEqual([]);
  });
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
