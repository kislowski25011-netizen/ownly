import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, newAccount, watchErrors } from "./support";

/** The day in the zone of the account. Around midnight UTC is still on the day before. */
const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const toast = (page: Page, text: string) => expect(page.getByText(text, { exact: true }).last()).toBeVisible();

async function addOrder(
  page: Page,
  order: { shop: string; ordered: number; delivered?: number; products: [string, string][] },
) {
  await page.goto("/orders/new");
  await page.getByRole("combobox", { name: "Shop" }).fill(order.shop);
  await page.getByText(order.delivered === undefined ? "Not yet" : "Another day", { exact: true }).click();
  if (order.delivered !== undefined) await page.getByLabel("Delivered on").fill(daysAgo(order.delivered));
  for (const [i, [name]] of order.products.entries()) {
    if (i > 0) await page.getByRole("button", { name: "Add product" }).click();
    await page.getByRole("textbox", { name: "Product" }).nth(i).fill(name);
  }
  await page.getByText("Add more").click();
  await page.getByLabel("Ordered on").fill(daysAgo(order.ordered));
  if (order.products.length === 1) await page.getByLabel("You paid").fill(order.products[0][1]);
  else
    for (const [i, [, price]] of order.products.entries()) {
      await page.getByLabel("Price each").nth(i).fill(price);
      await page.getByLabel("Price each").nth(i).blur();
    }
  await page.getByRole("button", { name: "Add order" }).click();
  await page.waitForURL(/orders\/[0-9a-f-]{36}$/);
  return page.url();
}

test("withdraw, send back, get too little and ask for the rest", async ({ page, playwright, baseURL }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await newAccount(page);
  const order = await addOrder(page, {
    shop: "Werkhalle Nord",
    ordered: 6,
    delivered: 3,
    products: [
      ["Desk lamp", "80"],
      ["Oak shelf", "20"],
    ],
  });

  await test.step("the deadline goes into the calendar, for the owner only", async () => {
    await expect(page.getByRole("heading", { name: /^You can return this until/ })).toBeVisible();
    await expect(
      page.getByText("We don't send emails yet.").or(page.getByText("Also remind me by email")),
    ).toBeVisible();
    const link = page.getByRole("link", { name: "Add to calendar" });
    const [file] = await Promise.all([page.waitForEvent("download"), link.click()]);
    const text = await readFile(await file.path(), "utf8");
    expect(text).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(text).toMatch(/DTSTART;VALUE=DATE:\d{8}\r\n/);
    expect(text).toContain("BEGIN:VALARM");
    const href = (await link.getAttribute("href"))!;
    const visitor = await playwright.request.newContext({ baseURL });
    expect((await visitor.get(href, { maxRedirects: 0 })).status()).toBe(401);
    expect((await page.request.get(href.replace(/[0-9a-f]{8}-/, "00000000-"))).status()).toBe(404);
  });

  await test.step("one product goes back, the shop is told first", async () => {
    await page.getByRole("link", { name: "Start return" }).click();
    await page.getByRole("checkbox", { name: /Desk lamp/ }).check();
    await expect(page.getByLabel("Refund you expect")).toHaveValue("80,00");
    await page.getByRole("button", { name: "Start return" }).click();
    await page.waitForURL(/returns\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: /^Tell the shop by .* that you are withdrawing/ })).toBeVisible();
    await page.getByRole("button", { name: "Write to the shop" }).click();
    // The shop is German, the app is English.
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
      /hiermit widerrufe ich[\s\S]*1 x Desk lamp/,
    );
    await page.getByLabel("Your full name").fill("Alex Example");
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/Alex Example$/);
    await expect(page.getByRole("link", { name: "Open in email" })).toHaveAttribute(
      "href",
      /^mailto:[^?]*\?subject=Widerruf/,
    );
    await page.getByLabel("Language of the message").selectOption("en");
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/I withdraw from my contract/);
    await expectAccessible(page);
    await page.getByRole("button", { name: "I sent it today" }).click();
    await toast(page, "Noted for today");
    await expect(page.getByRole("heading", { name: /^Send it back by/ })).toBeVisible();
  });

  await test.step("a part of the money arrives", async () => {
    await page.getByRole("button", { name: "I sent it back" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page
        .getByRole("heading", { name: "€80.00 still to come back." })
        .or(page.getByRole("heading", { name: /80,00.*still to come back/ })),
    ).toBeVisible();
    await page.getByRole("button", { name: "Money arrived" }).click();
    await page.getByLabel("Amount received").fill("60");
    await expect(page.getByText(/20,00.*less than expected/)).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Ask for the rest" }).click();
    await expect(page.getByRole("heading", { name: /20,00.*still missing/ })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/Es fehlen 20,00/);
    await page.goto("/spending?month=" + daysAgo(6).slice(0, 7));
    await expect(page.getByRole("main")).toContainText("40,00");
  });

  await test.step("the rest of the order can still go back, or be kept", async () => {
    await page.goto(order);
    await page.goto(`${order}/return`);
    await expect(page.getByRole("checkbox", { name: /Desk lamp/ })).toHaveCount(0);
    await expect(page.getByText("Oak shelf")).toBeVisible();
  });

  await test.step("a credit counts, a typo is asked about", async () => {
    await page.goto(order);
    await page.getByRole("link", { name: "Something is wrong" }).click();
    await expectAccessible(page);
    await page.getByRole("link", { name: /The wrong amount came back/ }).click();
    await page.getByRole("button", { name: "Got money back" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Amount/).fill("500");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog.getByText("That is more than you paid. Is that right?")).toBeVisible();
    await dialog.getByLabel(/Amount/).fill("5");
    await dialog.getByRole("button", { name: "Save", exact: true }).click();
    await toast(page, "Money back saved");
    await page.goto(order);
    await expect(page.getByRole("main")).toContainText("After refunds");
    await expect(page.getByRole("main")).toContainText("35,00");
  });
  expect(errors).toEqual([]);
});

test("a note typed while the last one is being saved is not lost", async ({ page }) => {
  await newAccount(page);
  await addOrder(page, { shop: "Zalando", ordered: 6, delivered: 3, products: [["Scarf", "30"]] });
  await page.getByRole("link", { name: "Start return" }).click();
  await page.getByLabel(/Scarf/).check();
  await page.getByRole("button", { name: "Start return" }).click();
  await page.waitForURL(/returns\/[0-9a-f-]{36}$/);
  await page.route("**/returns/**", async (route) => {
    if (route.request().method() === "POST") await new Promise((done) => setTimeout(done, 1200));
    await route.continue();
  });
  const notes = page.getByLabel("Notes");
  await notes.fill("Label came by email");
  await page.getByRole("button", { name: "Save note" }).click();
  await notes.pressSequentially(", box 2");
  await toast(page, "Note saved");
  await expect(notes).toHaveValue("Label came by email, box 2");
  await expect(page.getByRole("button", { name: "Save note" })).toBeEnabled();
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("button", { name: "Save note" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Save note" })).toBeFocused();
  await page.unrouteAll({ behavior: "wait" });
  await page.reload();
  await expect(notes).toHaveValue("Label came by email, box 2");
});

test("keep it, and find help when it breaks 14 months later", async ({ page }) => {
  test.setTimeout(90_000);
  await newAccount(page);
  await test.step("keeping it ends the warnings and can be undone", async () => {
    const order = await addOrder(page, { shop: "Werkhalle", ordered: 15, delivered: 12, products: [["Drill", "99"]] });
    await page.goto("/overview");
    await expect(page.getByRole("main")).toContainText(/You can still return .* until|last day to return/);
    await page.goto(order);
    await page.getByRole("button", { name: "I'm keeping it" }).click();
    await expect(page.getByRole("heading", { name: "You are keeping this." })).toBeFocused();
    await page.goto("/overview");
    await expect(page.getByRole("main")).not.toContainText(/You can still return .* until|last day to return/);
    await page.goto(order);
    await page.getByRole("button", { name: "Return it after all" }).click();
    await expect(page.getByRole("heading", { name: /^You can return this until/ })).toBeVisible();
  });
  await test.step("the way to a letter about the defect", async () => {
    await addOrder(page, { shop: "Werkhalle", ordered: 430, delivered: 425, products: [["Kettle", "49"]] });
    await expect(page.getByRole("heading", { name: /^The return window ended on/ })).toBeVisible();
    await page.getByRole("link", { name: "Something is broken" }).click();
    await expect(page.getByRole("main")).toContainText("(estimated)");
    await page.getByLabel("What is broken?").fill("It does not switch off");
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
      /Kettle[\s\S]*It does not switch off[\s\S]*Reparatur/,
    );
    await expectAccessible(page);
  });
  await test.step("deleting sits behind the menu and asks first", async () => {
    await page.goBack();
    await page.getByRole("button", { name: "More actions" }).click();
    await page.getByRole("menuitem", { name: "Delete order" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "More actions" })).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByRole("menuitem", { name: "Delete order" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: /Delete/ })
      .click();
    await page.waitForURL(/\/orders$/);
    await expect(page.getByRole("main")).not.toContainText("Kettle");
  });
});

test("parcels that arrive and parcels that do not", async ({ page }) => {
  await newAccount(page);
  await addOrder(page, { shop: "Werkhalle", ordered: 40, products: [["Rug", "120"]] });
  await expect(page.getByRole("heading", { name: "This has not arrived after 40 days." })).toBeVisible();
  await page.getByRole("link", { name: "Write to the shop" }).click();
  await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(/nicht bei mir angekommen:\n\n- 1 x Rug/);
  await expectAccessible(page);
  await page.goBack();
  await page.getByRole("button", { name: /Mark as delivered/ }).click();
  await page.getByRole("dialog").getByLabel("Delivered on").fill(daysAgo(1));
  await page.getByRole("dialog").getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^You can return this until/ })).toBeVisible();
});

test("a message goes to the right address of the shop, with a copy, and is remembered", async ({ page, request }) => {
  const errors = watchErrors(page);
  const email = await newAccount(page);
  const mails = async () =>
    (await (await request.get("http://127.0.0.1:54324/api/v1/search", { params: { query: `cc:${email}` } })).json())
      .messages as { ID: string }[];
  const url = await addOrder(page, { shop: "Zalando", ordered: 40, products: [["Coat", "120"]] });
  await page.goto(`${url}/help?about=missing`);
  const to = page.getByLabel("Email address of Zalando");
  await expect(to).toHaveValue("impressum@zalando.de");

  await test.step("without a name or an address nothing leaves", async () => {
    await to.fill("nobody");
    await page.getByLabel("Your full name").fill("");
    await page.getByRole("button", { name: "Send email" }).click();
    await expect(page.getByText("Enter the shop's email address.")).toBeVisible();
    await expect(page.getByText("Enter your name, so the shop knows who is writing.")).toBeVisible();
    expect(await mails()).toHaveLength(0);
  });
  await test.step("one press sends it", async () => {
    await to.fill("impressum@zalando.de");
    await page.getByLabel("Your full name").fill("Alex Example");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Send email" }).click();
    await expect(page.getByText(/^Sent to impressum@zalando\.de on /)).toBeVisible();
    const [found, ...more] = await mails();
    expect(more).toHaveLength(0);
    const mail = await (await request.get(`http://127.0.0.1:54324/api/v1/message/${found.ID}`)).json();
    expect(mail.To[0].Address).toBe("impressum@zalando.de");
    expect(mail.ReplyTo[0].Address).toBe(email);
    expect(mail.From.Name).toBe("Alex Example (OWNLY AI)");
    expect(mail.Text).toContain("1 x Coat");
    expect(mail.Text).toContain(`Antworten bitte an ${email}`);
  });
  await test.step("a second press right after does not", async () => {
    await page.getByRole("button", { name: "Send email" }).click();
    await expect(page.getByText("You sent this message a moment ago.")).toBeVisible();
    expect(await mails()).toHaveLength(1);
  });
  await test.step("a withdrawal goes to its own address and counts as told", async () => {
    await addOrder(page, { shop: "Zalando", ordered: 5, delivered: 2, products: [["Scarf", "30"]] });
    await page.getByRole("link", { name: "Start return" }).click();
    await page.getByRole("button", { name: "Start return" }).click();
    await page.waitForURL(/returns\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Write to the shop" }).click();
    await expect(page.getByLabel("Email address of Zalando")).toHaveValue("widerruf@zalando.de");
    await page.getByLabel("Your full name").fill("Alex Example");
    await page.getByRole("button", { name: "Send email" }).click();
    await toast(page, "Email sent. A copy is in your mailbox.");
    await expect(page.getByText("Told the shop", { exact: true })).toBeVisible();
    expect(await mails()).toHaveLength(2);
  });
  expect(errors).toEqual([]);
});
