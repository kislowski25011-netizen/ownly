import { expect, test } from "@playwright/test";
import { SAMPLE_STATE, watchErrors } from "./support";

const day = (offset: number) => {
  const berlin = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  return new Date(Date.parse(`${berlin}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
};
const long = (date: string) =>
  new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(date));
const short = (date: string, locale: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(date),
  );

test.describe("a visitor from Germany", () => {
  test.use({ locale: "de-DE" });

  test("moves the delivery day with the keyboard and sees what follows", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    const main = page.getByRole("main");
    await page.getByLabel("Gekauft bei").selectOption({ label: "Zalando" });
    const slider = page.getByRole("slider", { name: "Dein Paket kam" });
    await slider.press("End");
    await expect(slider).toHaveAttribute("aria-valuetext", "Heute");
    await expect(main.getByRole("status")).toContainText(long(day(30)));
    await expect(main).toContainText("Geschätzt. Noch 30 Tage.");
    await slider.press("ArrowLeft");
    await expect(main.getByRole("status")).toContainText(long(day(29)));
    await slider.press("Home");
    await expect(main.getByRole("status")).toContainText("Zu spät zum Zurückgeben.");
    // No money without a return, but the rights for a broken product stay.
    const demo = main.getByRole("region", { name: "Probier es aus: Wann kam dein letztes Paket?" });
    await expect(demo.getByText("Zurückschicken", { exact: true })).toBeVisible();
    await expect(demo.getByText("Geld zurück", { exact: true })).toHaveCount(0);
    await expect(main.getByText(/^mindestens bis/)).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("scrolls into the open parcel and out again into the page", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    const film = page.locator("[data-film]");
    const card = film.getByText("Die Erstattung", { exact: true });
    await expect(card).toBeHidden();
    await expect(page.locator("canvas[data-ready]")).toHaveCSS("opacity", "1");
    await page.getByRole("button", { name: "Paket öffnen" }).press("Enter");
    await expect(card).toBeVisible();
    await expect(film.getByText("Beispiel: Rucksack, 89,90")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
    await page.keyboard.press("Home");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("gets one still picture with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const frames: string[] = [];
    page.on("request", (r) => /\/film\/\d+\/(land|port)\//.test(r.url()) && frames.push(r.url()));
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("[data-film]")).toHaveAttribute("data-still", "true");
    await expect(page.getByRole("button", { name: "Paket öffnen" })).toBeHidden();
    const height = await page.locator("[data-film]").evaluate((el) => el.getBoundingClientRect().height);
    expect(height).toBeLessThanOrEqual(Math.max(page.viewportSize()!.height, 576));
    expect(frames).toEqual([]);
  });

  test("opens, turns and closes the example parcel", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/login");
    await expect(page.getByText(/Beispiel: Rucksack/)).toBeVisible();
    const invoice = page.getByRole("button", { name: /^Die Rechnung/ });
    await invoice.click();
    await expect(invoice).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Die Rechnung liegt beim Kauf.")).toBeVisible();

    const stage = page.locator("[data-open][data-ready]");
    const angle = () => stage.evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue("--ry")));
    const box = (await stage.boundingBox())!;
    const y = box.y + box.height * 0.75;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 150, y, { steps: 5 });
    await expect.poll(angle).toBeGreaterThan(20);
    await page.mouse.up();
    await page.mouse.move(5, 5);
    await expect.poll(angle).toBeCloseTo(-32, 0);

    await page.getByRole("button", { name: "Paket schließen" }).press("Enter");
    await expect(invoice).toBeHidden();
    await page.getByRole("button", { name: "Paket öffnen" }).press("Enter");
    await expect(invoice).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the six notes become one entry while the page scrolls", async ({ page }) => {
    await page.goto("/");
    const place = page.getByText("in deinem Download-Ordner");
    const entry = page.locator("dl", { has: place });
    await expect(place).toHaveCSS("opacity", "1");
    // The section ends where the next one begins.
    await page
      .getByRole("heading", { name: "Ein Kauf, vom Lager bis zur Reparatur" })
      .evaluate((el) =>
        scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight - 160, behavior: "instant" }),
      );
    await expect(place).toHaveCSS("opacity", "0");
    await expect(entry.getByText("Rucksack.pdf")).toHaveCSS("opacity", "1");
  });

  test("a note can be picked up and swings back", async ({ page }) => {
    await page.goto("/");
    const note = page.locator("[data-loose] dl > div", { hasText: "in deinem Download-Ordner" });
    await note.evaluate((el) => {
      const track = el.closest("[data-loose]")!.parentElement!;
      scrollTo({ top: track.getBoundingClientRect().top + scrollY, behavior: "instant" });
    });
    const moved = () => note.evaluate((el) => Math.abs(parseFloat(el.style.translate || "0")));
    const box = (await note.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 200, box.y + box.height / 2, { steps: 5 });
    expect(await moved()).toBeGreaterThan(150);
    await page.mouse.up();
    await expect.poll(moved).toBeLessThan(2);
  });

  test("the van drives to every station of a purchase, by button and by hand", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/");
    const stations = page.getByRole("navigation", { name: "Stationen eines Kaufs" });
    const section = page.locator("section", { has: stations });
    const van = section.locator("[data-part=van]");
    const place = () => van.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
    const last = page.getByRole("heading", { name: "Kaputt?" });
    await expect(last).toBeHidden();
    const start = await place();
    await stations.getByRole("button", { name: "Kaputt?" }).press("Enter");
    await expect(stations.getByRole("button", { name: "Kaputt?" })).toHaveAttribute("aria-current", "step");
    await expect(last).toBeVisible();
    await expect(section.getByText("Garantie des Herstellers")).toBeVisible();
    await expect(section.locator("[data-van]")).toHaveAttribute("data-van", "there");
    expect(await place()).toBeGreaterThan(start + 1000);
    expect(errors).toEqual([]);

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.reload();
    await expect(stations).toBeHidden();
    for (const name of ["Bestellt", "Angekommen", "Geld zurück", "Kaputt?"])
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  });

  test("checks a deadline and saves it as a calendar file", async ({ page }) => {
    await page.goto("/rueckgabefrist");
    await page.getByLabel("Gekauft bei").selectOption({ label: "Zalando" });
    await page.getByLabel("Geliefert am").fill(day(-3));
    await expect(page.getByRole("status")).toContainText(long(day(27)));
    await expect(page.getByRole("link", { name: "Seite von Zalando" })).toHaveAttribute("href", /zalando\.de/);
    await page.getByLabel("Geliefert am").fill(day(3));
    await expect(page.getByText("Die Frist beginnt erst, wenn das Paket da ist.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveCount(0);

    // A shop that counts from the order asks for that day and does not guess it.
    await page.getByLabel("Geliefert am").fill(day(-3));
    await page.getByLabel("Gekauft bei").selectOption({ label: "IKEA" });
    await expect(page.getByRole("status")).toContainText("Mindestens bis");
    await page.getByLabel("Bestellt am").fill(day(-10));
    await expect(page.getByRole("status")).toContainText(long(day(355)));
    const href = await page.getByRole("link", { name: "Termin im Kalender speichern" }).getAttribute("href");
    const file = await page.request.get(href!);
    expect(file.headers()["content-type"]).toContain("text/calendar");
    const text = await file.text();
    expect(text).toContain(`DTSTART;VALUE=DATE:${day(355).replaceAll("-", "")}`);
    expect(text).toContain("SUMMARY:Rückgabefrist bei IKEA endet (geschätzt)");

    await page.getByRole("link", { name: "Alles zur Rückgabe bei IKEA" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rückgabefrist bei IKEA: 365 Tage");
  });

  test("gets no date for a purchase from a private person", async ({ page }) => {
    await page.goto(`/rueckgabefrist?shop=vinted&delivered=${day(-1)}`);
    await expect(page.getByRole("status")).toContainText("hängt vom Verkäufer ab");
    await page.getByLabel("Wer hat verkauft?").selectOption("business");
    await expect(page.getByRole("status")).toContainText("Zurückgeben kannst du es bis");
  });

  test.describe("without scripts", () => {
    test.use({ javaScriptEnabled: false });
    test("reads the start page and gets an answer from the form", async ({ page }) => {
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Dein Paket ist da.");
      await expect(page.getByRole("status").first()).toContainText("Zurückgeben kannst du es bis");
      // What cannot react is not shown.
      await expect(page.getByRole("slider")).toBeHidden();
      await expect(page.getByLabel("Gekauft bei")).toBeHidden();
      await page.getByRole("link", { name: "Anderen Shop oder genauen Tag prüfen" }).click();
      await page.getByLabel("Gekauft bei").selectOption({ label: "Zalando" });
      await page.getByLabel("Geliefert am").fill(day(-5));
      await page.getByRole("button", { name: "Frist ausrechnen" }).click();
      await page.waitForURL(/shop=zalando/);
      await expect(page.getByRole("status")).toContainText(long(day(25)));
    });
  });
});

test("every shop page has its own title, address and translation", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const addresses = [...sitemap.matchAll(/<loc>[^<]*?(\/rueckgabefrist\/[^<]+)<\/loc>/g)].map((m) => m[1]!);
  expect(addresses.length).toBeGreaterThan(25);
  const titles = new Set<string>();
  for (const address of addresses) {
    const response = await request.get(address);
    expect(response.status(), address).toBe(200);
    const html = await response.text();
    titles.add(html.match(/<title>([^<]+)/)![1]!);
    expect(html, address).toMatch(new RegExp(`rel="canonical" href="[^"]*${address}"`));
  }
  expect(titles.size).toBe(addresses.length);

  await page.goto("/en/return-deadline/zalando");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Return period at Zalando: 30 days");
  await expect(page.locator('link[rel="alternate"][hreflang="de"]')).toHaveAttribute(
    "href",
    /\/rueckgabefrist\/zalando$/,
  );
  await expect(page.getByRole("main")).toContainText(short(day(30), "en-GB"));
  // The switch in the footer stays on the page of this shop.
  await page.getByRole("link", { name: "Deutsch" }).click();
  await page.waitForURL("**/rueckgabefrist/zalando");
});

test("unknown addresses are missing, and only the app asks for a login", async ({ request }) => {
  const get = (path: string) => request.get(path, { maxRedirects: 0 });
  for (const path of ["/gibt-es-nicht", "/en/nothing", "/rueckgabefrist/kein-shop", "/rueckgabefrist/amazon"]) {
    const response = await get(path);
    expect(response.status(), path).toBe(404);
    expect(await response.text(), path).toMatch(/Seite nicht gefunden|Page not found/);
  }
  for (const path of ["/overview", "/orders/x", "/settings"]) expect((await get(path)).status(), path).toBe(307);
  expect((await get("/api/calendar/shop?shop=nope&delivered=2026-12-20")).status()).toBe(404);
  expect((await get("/api/calendar/shop?shop=zalando&delivered=soon")).status()).toBe(404);
});

test.describe("signed in", () => {
  test.use({ storageState: SAMPLE_STATE });
  test("an unknown address is missing too", async ({ request }) => {
    expect((await request.get("/gibt-es-nicht", { maxRedirects: 0 })).status()).toBe(404);
  });
});

test("the site says that it is a test version while the operator is not named", async ({ page }) => {
  test.skip(Boolean(process.env.OPERATOR_NAME), "The operator is set on this machine.");
  await page.goto("/en/legal-notice");
  await expect(page.getByRole("heading", { name: "This legal notice is not complete" })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("contentinfo")).toContainText("This is a test version.");
  await page.goto("/en/contact");
  await expect(page.getByRole("heading", { name: "There is no contact address yet" })).toBeVisible();
});
