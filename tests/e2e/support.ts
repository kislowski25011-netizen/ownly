import AxeBuilder from "@axe-core/playwright";
import { expect, type BrowserContext, type Page } from "@playwright/test";

export const SAMPLE_STATE = "tests/.auth/sample-account.json";

export async function signUp(page: Page, name = "Alex") {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("First name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/welcome");
  return email;
}

/** A new account that skips the optional parts of the first steps. */
export async function newAccount(page: Page, name?: string) {
  const email = await signUp(page, name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Get started" }).click();
  await page.waitForURL((url) => url.pathname !== "/welcome");
  return email;
}

/** Saves a language like the switch in the footer does. */
export const speak = (context: BrowserContext, language: "de" | "en") =>
  context.addCookies([{ name: "ownly-language", value: language, url: "http://localhost:3000" }]);

/** Collects what a visitor would never see but a developer should: console errors and crashes. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

export async function expectAccessible(page: Page) {
  // Entrance animations change opacity, which would distort the contrast measurement. What follows the scroll position
  // counts as running for ever, but stands still as long as nobody scrolls.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== "running" ||
          a.timeline !== document.timeline ||
          a.effect?.getTiming().iterations === Infinity,
      ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

export async function expectNoOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}
