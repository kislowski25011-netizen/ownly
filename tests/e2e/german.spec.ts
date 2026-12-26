import { expect, test } from "@playwright/test";
import { expectNoOverflow, watchErrors } from "./support";

test.describe("a visitor from Germany", () => {
  test.use({ locale: "de-DE" });

  test("signs up, looks around and changes the language", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Alles, was du kaufst.");
    await page.getByRole("link", { name: "Kostenloses Konto erstellen" }).first().click();
    await page.getByLabel("Vorname").fill("Jule");
    await page.getByLabel("E-Mail").fill(`e2e-de-${Date.now()}@example.com`);
    await page.getByLabel("Passwort").fill("kurz");
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await expect(page.getByText("Nimm mindestens 10 Zeichen.")).toBeVisible();
    await page.getByLabel("Passwort").fill("richtig langes passwort");
    await page.getByRole("button", { name: "Konto erstellen" }).click();
    await page.waitForURL("**/welcome");
    await page.getByRole("button", { name: "Weiter" }).click();
    await page.getByText("Erst mal umschauen").click();
    await page.getByRole("button", { name: "Beispieldaten laden" }).click();
    await page.waitForURL("**/overview");

    // Names from the database, dates and amounts follow the language too.
    await page.goto("/spending");
    await expect(page.locator("main")).toContainText(/\d,\d{2}\s€/);
    await expect(page.locator("main")).toContainText("Bücher & Medien");
    await page.goto("/orders");
    await expect(page.locator("main")).toContainText("Kabellose Kopfhörer");
    await page.goto("/assistant");
    await page.getByRole("button", { name: "Welche Einkäufe kann ich noch zurückgeben?" }).click();
    await expect(page.getByText("Das kannst du wahrscheinlich noch zurückgeben:")).toBeVisible();

    await page.goto("/settings");
    await page.getByRole("button", { name: "English" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(errors).toEqual([]);
  });

  test("a link to the English page stays English, and the footer switches back", async ({ page }) => {
    await page.goto("/en/privacy");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What happens with your data");
    await page.getByRole("link", { name: "Deutsch" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Was mit deinen Daten passiert");
    expect(new URL(page.url()).pathname).toBe("/privacy");
    await page.setViewportSize({ width: 320, height: 700 });
    await expectNoOverflow(page);
  });
});

test("a visitor from another country gets the English address", async ({ page }) => {
  await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/en");
});

test("the switch never leads to another site", async ({ request }) => {
  for (const referer of ["https://example.com/login", "http://localhost:3000//example.com/x"]) {
    const response = await request.get("/language?to=de", { headers: { referer }, maxRedirects: 0 });
    expect(new URL(response.headers().location!, "http://localhost:3000").host).toBe("localhost:3000");
  }
});
