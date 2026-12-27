import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { expectAccessible, newAccount, SAMPLE_STATE, speak } from "./support";

test.describe("sample account", () => {
  test.use({ storageState: SAMPLE_STATE });

  test("the export holds the records and the uploaded files", async ({ page }) => {
    await page.goto("/settings");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Download my data" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^ownly-ai-export-\d{4}-\d\d-\d\d\.zip$/);
    const files = unzipSync(await readFile(await download.path()));
    const records = JSON.parse(strFromU8(files["records.json"]!));
    expect(records.orders.length).toBeGreaterThan(3);
    expect(files["missing-files.txt"]).toBeUndefined();
    expect(records.documents.length).toBeGreaterThan(0);
    for (const document of records.documents)
      expect(files[document.file]?.length, document.file).toBe(document.size_bytes);
  });
});

test("without a connection the app says so in the chosen language and keeps no purchases", async ({
  page,
  context,
}) => {
  await newAccount(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await context.setOffline(true);
  await page.goto("/orders");
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
  await expectAccessible(page);
  const stored = await page.evaluate(async () => {
    const names = await caches.keys();
    const pages = await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)));
    return pages.flat().map((url) => new URL(url).pathname);
  });
  expect(stored).toEqual(["/offline.en.html"]);
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  await speak(context, "de");
  await page.reload();
  await page.waitForLoadState("networkidle");
  // The new version takes over at the latest when the app is opened the next time.
  await page.close();
  const next = await context.newPage();
  await next.goto("/orders");
  await expect
    .poll(() => next.evaluate(async () => (await caches.keys()).join()), { timeout: 10_000 })
    .toBe("ownly-offline-1-de");
});

test("the app can be installed", async ({ page, request }) => {
  await page.goto("/login");
  const address = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await request.get(address!)).json();
  expect(manifest).toMatchObject({ name: "OWNLY AI", start_url: "/overview", display: "standalone" });
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.headers()["content-type"], icon.src).toBe("image/png");
  }
  await newAccount(page);
  await page.goto("/settings");
  await expect(page.getByText(/Add to Home Screen/)).toBeVisible();
  // Browsers under test never offer the installation, so the test plays the browser.
  // The page can be visible before it listens, so the offer is repeated until it was heard.
  const install = page.getByRole("button", { name: "Install app" });
  await expect(async () => {
    await page.evaluate(() =>
      window.dispatchEvent(Object.assign(new Event("beforeinstallprompt"), { prompt: async () => {} })),
    );
    await expect(install).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 10_000 });
  await install.click();
  await expect(page.getByText(/Add to Home Screen/)).toBeVisible();
});

test("an error in the browser is reported without what the person typed", async ({ page, request }) => {
  await page.goto("/login");
  // The page listens for errors once its scripts have run.
  await page.waitForLoadState("networkidle");
  const [report] = await Promise.all([
    page.waitForRequest((r) => r.url().endsWith("/api/errors")),
    page.evaluate(
      () =>
        void setTimeout(() => {
          throw new RangeError("anna@example.com");
        }),
    ),
  ]);
  expect((await report.response())?.status()).toBe(204);
  expect(report.postDataJSON()).toMatchObject({ name: "RangeError", place: "/login" });
  expect(report.postData()).not.toContain("anna");
  // Another website cannot fill the list.
  const data = { name: "Error", place: "/", frames: [] };
  expect((await request.post("/api/errors", { data, headers: { origin: "https://evil.example" } })).status()).toBe(403);
});
