import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { Client } from "pg";
import { expectAccessible, expectNoOverflow, newAccount, watchErrors } from "./support";

const PASSWORD = "correct horse battery";
const MAILPIT = "http://127.0.0.1:54324/api/v1";
const DATABASE = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

/** Ends the session like an expired one: the page stays open, the next request comes without it. */
const endSession = (context: BrowserContext) => context.clearCookies({ name: /^sb-/ });
const german = (context: BrowserContext, baseURL: string) =>
  context.addCookies([{ name: "ownly-language", value: "de", url: baseURL }]);

/** Violations are events of the document, so they are collected from the first script on. */
async function watchPolicy(page: Page) {
  const found: string[] = [];
  await page.exposeFunction("reportViolation", (text: string) => found.push(text));
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { reportViolation(text: string): void }).reportViolation(
        `${e.effectiveDirective} ${e.blockedURI} on ${location.pathname}`,
      ),
    ),
  );
  return found;
}

test("the script policy holds on public pages and stops scripts it does not know", async ({ page, request }) => {
  const violations = await watchPolicy(page);
  const errors = watchErrors(page);
  for (const path of [
    "/",
    "/en/privacy",
    "/en/return-deadline/zalando",
    "/login",
    "/signup",
    "/auth/confirm?token_hash=x&type=email",
    "/no-such-page",
  ]) {
    const response = await page.goto(path);
    expect(response?.headers()["content-security-policy"], path).toMatch(/'nonce-[^']+' 'strict-dynamic'/);
    await page.waitForLoadState("networkidle");
  }
  expect(violations).toEqual([]);
  expect(errors.filter((e) => !e.includes("404"))).toEqual([]);

  // Two answers never share a nonce.
  const nonce = async () =>
    (await request.get("/login")).headers()["content-security-policy"]!.match(/nonce-([^']+)/)![1];
  expect(await nonce()).not.toBe(await nonce());

  // The chosen theme is set before the page is shown, by the one inline script that has the nonce.
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectAccessible(page);

  // What an attacker would try: a handler in a tag, an inline script, a foreign script, a worker from a text.
  const ran = await page.evaluate(async () => {
    const w = window as unknown as Record<string, boolean>;
    document.body.insertAdjacentHTML("beforeend", `<img src="data:," onerror="window.byHandler = true">`);
    const inline = document.createElement("div");
    inline.innerHTML = '<iframe srcdoc="<script>parent.byFrame = true</script>"></iframe>';
    document.body.append(inline);
    let worker = true;
    try {
      const made = new Worker(URL.createObjectURL(new Blob(["postMessage(1)"])));
      worker = await new Promise((done) => {
        made.onmessage = () => done(true);
        made.onerror = () => done(false);
      });
    } catch {
      worker = false;
    }
    await new Promise((done) => setTimeout(done, 300));
    return { handler: w.byHandler === true, frame: w.byFrame === true, worker };
  });
  expect(ran).toEqual({ handler: false, frame: false, worker: false });
  expect(violations.length).toBeGreaterThanOrEqual(2);

  // A worker from our own address is allowed. Reading PDFs in the browser needs one.
  const own = await page.evaluate(
    () =>
      new Promise((done) => {
        const worker = new Worker("/sw.js");
        worker.onerror = () => done("failed");
        setTimeout(() => done("running"), 500);
      }),
  );
  expect(own).toBe("running");
});

test("an inline script in the answer of the server does not run", async ({ page }) => {
  await page.route("**/login", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace("<body", "<script>window.injected = true</script><body");
    await route.fulfill({ response, body });
  });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { injected?: boolean }).injected)).toBeUndefined();
  // The page itself still works.
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByLabel("Email")).toBeFocused();
});

test("a login link cannot lead to another site", async ({ page, baseURL }) => {
  const email = await newAccount(page);
  for (const next of ["/%09/evil.example", "/%0A/evil.example", "//evil.example", "/%5Cevil.example"]) {
    await page.context().clearCookies();
    await page.goto(`/login?next=${next}`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Log in" }).click();
    await page.waitForURL(`${baseURL}/overview`);
  }
  // Already signed in: straight to where the link wanted to go, but only inside this site.
  await page.goto("/login?next=/orders");
  expect(new URL(page.url()).pathname).toBe("/orders");
  await page.goto("/login?next=/%09/evil.example");
  expect(page.url()).toBe(`${baseURL}/overview`);
});

test("the session cookie is out of reach for scripts and ends", async ({ page }) => {
  await newAccount(page);
  const cookies = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) {
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Lax");
    expect(cookie.expires - Date.now() / 1000).toBeLessThan(91 * 86_400);
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");
});

test("a form survives the end of the session", async ({ page, context, baseURL }) => {
  const email = await newAccount(page);
  await german(context, baseURL!);
  await page.goto("/settings");
  await page.getByLabel("Vorname").fill("Bernd");
  await endSession(context);
  await page.getByRole("button", { name: "Speichern", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Du bist abgemeldet" });
  await expect(dialog).toBeVisible();
  await expect(page.getByText(/Keine Verbindung/)).toHaveCount(0);
  await expectAccessible(page);

  // Closing it keeps the form, and the reason stays readable.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Du bist abgemeldet. Deine Eingaben bleiben hier stehen.")).toBeVisible();
  await expect(page.getByLabel("Vorname")).toHaveValue("Bernd");

  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await dialog.getByLabel("E-Mail").fill(email);
  await dialog.getByLabel("Passwort").fill("wrong password 1");
  await dialog.getByRole("button", { name: "Anmelden und weitermachen" }).click();
  await expect(dialog.getByText("E-Mail-Adresse oder Passwort stimmt nicht.")).toBeVisible();
  await dialog.getByLabel("Passwort").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Anmelden und weitermachen" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText("Einstellungen gespeichert")).toBeVisible();
  await page.reload();
  // Logging in also brings back the language of the account, which is English here.
  await expect(page.getByLabel("First name")).toHaveValue("Bernd");
});

test("what one person typed never lands in the account of another", async ({ page, context, browser }) => {
  const other = await browser.newContext();
  const second = await newAccount(await other.newPage());
  await other.close();
  await newAccount(page);
  await page.goto("/settings");
  await page.getByLabel("First name").fill("Secret of the first");
  await endSession(context);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "You are logged out" });
  await dialog.getByLabel("Email").fill(second);
  await dialog.getByLabel("Password").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Log in and continue" }).click();
  await page.waitForURL("**/overview");
  await page.goto("/settings");
  await expect(page.getByLabel("First name")).not.toHaveValue("Secret of the first");
});

test("mistakes in the forms of the account move the cursor there", async ({ page }) => {
  for (const [path, button] of [
    ["/signup", "Create account"],
    ["/login", "Log in"],
    ["/forgot-password", "Send link"],
  ] as const) {
    await page.goto(path);
    await page.getByRole("button", { name: button }).click();
    await expect(page.getByLabel("Email")).toBeFocused();
    await expect(page.getByLabel("Email")).toHaveAccessibleDescription("Enter a valid email address.");
  }
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeFocused();
});

test.describe("links from emails", () => {
  const linkFor = async (page: Page, email: string) => {
    let id = "";
    await expect
      .poll(async () => {
        const found = await (await page.request.get(`${MAILPIT}/search`, { params: { query: `to:${email}` } })).json();
        return (id = found.messages[0]?.ID ?? "");
      })
      .not.toBe("");
    const { HTML } = await (await page.request.get(`${MAILPIT}/message/${id}`)).json();
    // The local Supabase always writes the address of port 3000.
    return new URL(HTML.match(/href="([^"]+)"/)[1].replaceAll("&amp;", "&"));
  };

  test("work after a scanner has opened them, but only once", async ({ page }) => {
    const email = await newAccount(page);
    await page.context().clearCookies();
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send link" }).click();
    const { pathname, search } = await linkFor(page, email);
    // The scanner.
    for (let i = 0; i < 3; i++) expect((await page.request.get(pathname + search)).status()).toBe(200);

    await page.goto(pathname + search);
    await expectAccessible(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL("**/update-password");
    await page.getByLabel("New password").fill("a different horse 2");
    await page.getByRole("button", { name: "Save password" }).click();
    await page.waitForURL("**/overview**");

    await page.context().clearCookies();
    await page.goto(pathname + search);
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("heading", { name: "This link no longer works" })).toBeFocused();
    await page.getByRole("link", { name: "Request a new link" }).click();
    await page.waitForURL("**/forgot-password");
  });

  test("can be asked for again, and never tell whether an account exists", async ({ page, context, baseURL }) => {
    await german(context, baseURL!);
    await page.goto("/auth/confirm?token_hash=wrong&type=email");
    await expect(page.getByRole("heading", { name: "E-Mail-Adresse bestätigen" })).toBeVisible();
    await page.getByRole("button", { name: "Bestätigen" }).click();
    await expect(page.getByRole("heading", { name: "Dieser Link gilt nicht mehr" })).toBeVisible();
    await page.getByLabel("E-Mail").fill(`nobody-${Date.now()}@example.com`);
    await page.getByRole("button", { name: "Neuen Link senden" }).click();
    await expect(page.getByText(/Falls nobody-.* noch bestätigt werden muss/)).toBeVisible();
    await expectNoOverflow(page);
  });
});

test("a page that failed loads again after the retry", async ({ page }) => {
  const email = await newAccount(page);
  const pg = new Client({ connectionString: DATABASE });
  await pg.connect();
  try {
    const { rows } = await pg.query(
      `with u as (select id from auth.users where email = $1),
            c as (insert into public.ai_conversations (user_id, title) select id, 'x' from u returning id, user_id)
       insert into public.ai_messages (user_id, conversation_id, role, content, records)
       select user_id, id, 'assistant', 'The answer', '"broken"' from c returning conversation_id`,
      [email],
    );
    const id = rows[0].conversation_id as string;
    await page.goto(`/assistant?c=${id}`);
    await expect(page.getByRole("heading", { name: "This page could not be loaded" })).toBeVisible();
    await pg.query("update public.ai_messages set records = '[]' where conversation_id = $1", [id]);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("The answer", { exact: true })).toBeVisible();
  } finally {
    await pg.end();
  }
});

test("deleting an account takes files along that no document mentions", async ({ page }) => {
  const email = await newAccount(page);
  const pg = new Client({ connectionString: DATABASE });
  await pg.connect();
  try {
    const { rows } = await pg.query("select id from auth.users where email = $1", [email]);
    const user = rows[0].id as string;
    // An upload that broke off between storing the file and saving the row leaves exactly this.
    const cookie = (await page.context().cookies())
      .filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const session = JSON.parse(
      Buffer.from(
        cookie
          .map((c) => c.value)
          .join("")
          .replace(/^base64-/, ""),
        "base64url",
      ).toString(),
    );
    process.loadEnvFile(".env.local");
    for (const name of ["a.pdf", "deep/er/b.pdf"]) {
      const stored = await page.request.post(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/documents/${user}/${name}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/pdf" },
          data: Buffer.from("%PDF-1.4"),
        },
      );
      expect(stored.status()).toBe(200);
    }
    const left = async () =>
      (await pg.query("select count(*)::int as n from storage.objects where name like $1", [`${user}/%`])).rows[0].n;
    expect(await left()).toBe(2);

    await page.goto("/settings");
    await page.getByRole("button", { name: "Delete account" }).click();
    await page.getByLabel("Type DELETE to confirm").fill("DELETE");
    await page.getByRole("button", { name: "Delete my account" }).click();
    await page.waitForURL("**/login?notice=account-deleted");
    expect(await left()).toBe(0);
    expect((await pg.query("select 1 from auth.users where id = $1", [user])).rowCount).toBe(0);
  } finally {
    await pg.end();
  }
});

test("the answer is still there after going back", async ({ page }) => {
  await newAccount(page);
  const { rows, close } = await withDrill(page);
  expect(rows).toBe(1);
  await page.goto("/assistant");
  await page.getByLabel("Your question").fill("Until when is the warranty for my drill?");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/no warranty is saved/)).toBeVisible();
  await expect(page.getByText(/at least 18 Nov 2027 \(estimated\)/)).toBeVisible();
  await page.waitForURL(/\/assistant\?c=[0-9a-f-]{36}$/);
  // The next question can be typed while the address changes.
  await page.getByLabel("Your question").fill("Write me a poem");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText(/I cannot answer that yet/)).toBeVisible();
  await expect(page.getByText(/no warranty is saved/)).toBeVisible();

  await page.locator('main a[href^="/orders/"]').first().click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  await page.goBack();
  await expect(page.getByText(/no warranty is saved/)).toBeVisible();
  await expect(page.getByText(/I cannot answer that yet/)).toBeVisible();
  // A new question starts empty.
  await page.getByRole("button", { name: "New question" }).click();
  await expect(page.getByText(/no warranty is saved/)).toHaveCount(0);
  await close();
});

test("the search says why something was found", async ({ page, context, baseURL }) => {
  await newAccount(page);
  const { close } = await withDrill(page);
  await german(context, baseURL!);
  await page.goto("/overview");
  await page.keyboard.press("Control+k");
  const input = page.getByRole("combobox");
  await input.fill("2025 oma");
  await expect(page.getByRole("option", { name: /Cordless drill/ })).toContainText("Notiz: Geschenk für Oma");
  await expect(page.getByRole("option", { name: /Alle Bestellungen aus 2025/ })).toContainText("1 Bestellung");
  await input.fill("garantie");
  await expect(page.getByRole("option", { name: "Dokumente" })).toBeVisible();
  await expectAccessible(page);
  await input.fill("2025");
  await page.getByRole("option", { name: /Alle Bestellungen aus 2025/ }).click();
  await page.waitForURL(/from=2025-01-01/);
  await expect(page.getByRole("main")).toContainText("Cordless drill");
  await close();
});

/** One order of 2025, straight into the database, so the test does not depend on the order form. */
async function withDrill(page: Page) {
  const pg = new Client({ connectionString: DATABASE });
  await pg.connect();
  await page.goto("/settings");
  const email = await page
    .getByText(/^e2e-.*@example\.com$/)
    .first()
    .innerText();
  const { rowCount } = await pg.query(
    `with u as (select id from auth.users where email = $1),
          o as (insert into public.orders (user_id, retailer_id, status, ordered_on, delivered_on, currency, total_minor, notes)
                select u.id, r.id, 'delivered', '2025-11-14', '2025-11-18', 'EUR', 12900, 'Geschenk für Oma'
                from u, public.retailers r where r.user_id is null and r.sellers = 'shop' order by r.name limit 1 returning id, user_id)
     insert into public.order_items (user_id, order_id, position, name, quantity, unit_price_minor)
     select user_id, id, 1, 'Cordless drill', 1, 12900 from o`,
    [email],
  );
  return { rows: rowCount, close: () => pg.end() };
}
