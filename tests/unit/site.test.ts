import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkDeadline,
  currentExtensions,
  deliveryDayIsEnough,
  entryProblem,
  isChecked,
  isVisible,
  orderDayMatters,
  position,
  shopSlug,
  toPublicShop,
} from "@/features/marketing/shops";
import { readStart } from "@/features/marketing/start";
import { languageAlternates, localPath, readPublicPath } from "@/i18n/config";
import { translator } from "@/i18n/translate";
import { getOperator, missingOperatorVariables } from "@/lib/operator";
import { needsLogin, PRIVATE_AREAS } from "@/lib/private-areas";

const t = translator("en");
const today = "2026-12-27";
const row = {
  id: "1",
  name: "Shop",
  website: "shop.de",
  return_window_days: 30 as number | null,
  return_window_basis: "delivery",
  return_policy_url: "https://shop.de/returns" as string | null,
  policy_checked_on: "2026-12-20" as string | null,
  policy_note: "Food is excluded.",
  sellers: "shop",
  special: [] as Parameters<typeof toPublicShop>[0]["special"],
};
const extension = {
  counted_on: "order",
  from_on: "2026-10-27",
  to_on: "2026-12-01",
  until_on: "2026-12-31",
  days: null,
  policy_url: "https://shop.de/christmas",
  checked_on: "2026-12-20",
};
const entries = { deliveredOn: "2026-12-15", orderedOn: null, fromBusiness: null };

describe("public shop list", () => {
  it("makes short addresses from the website", () => {
    expect(shopSlug("C&A", "c-and-a.com")).toBe("c-and-a");
    expect(shopSlug("H&M", "www.hm.com")).toBe("hm");
    expect(shopSlug("Müller & Co", null)).toBe("m-ller-co");
  });
  it("shows no period that has no page behind it", () => {
    const hearsay = toPublicShop({ ...row, return_policy_url: null, special: [extension] });
    expect(hearsay).toMatchObject({ windowDays: null, note: null, checkedOn: null, special: [] });
    expect(isChecked(hearsay)).toBe(false);
    expect(isChecked(toPublicShop({ ...row, policy_checked_on: null }))).toBe(false);
    expect(isChecked(toPublicShop(row))).toBe(true);
  });
  it("forgets extensions that are over", () => {
    const shop = toPublicShop({ ...row, special: [extension] });
    expect(currentExtensions(shop, "2026-12-31")).toHaveLength(1);
    expect(currentExtensions(shop, "2027-01-01")).toHaveLength(0);
    // Only then the delivery day alone gives the right answer.
    expect(deliveryDayIsEnough(shop, "2026-12-31")).toBe(false);
    expect(deliveryDayIsEnough(shop, "2027-01-01")).toBe(true);
    expect(deliveryDayIsEnough(toPublicShop({ ...row, return_window_basis: "order" }), today)).toBe(false);
  });
});

describe("public deadline check", () => {
  it("gives return, law, refund and rights for one delivery day", () => {
    const check = checkDeadline(toPublicShop(row), entries, { today, t });
    expect(check.window).toMatchObject({ deadline: "2027-01-14", estimated: true, basis: "retailer" });
    expect(check.legalUntil).toBe("2026-12-29");
    expect(check.refundBy).toBe("2027-01-10");
    expect(check.rights?.endsOn).toBe("2028-12-15");
  });
  it("counts 14 days for a shop nobody chose and moves a holiday", () => {
    const check = checkDeadline(null, { ...entries, deliveredOn: "2026-12-11" }, { today, t });
    // Day 14 is 25 December. The 26th is a holiday, the 27th a Sunday.
    expect(check.window).toMatchObject({ deadline: "2026-12-28", basis: "withdrawal", state: "due_soon" });
    expect(check.window.explanation).toContain("the shop may allow longer");
  });
  it("promises no money after the deadline, but keeps the legal rights", () => {
    const check = checkDeadline(null, { ...entries, deliveredOn: "2026-11-01" }, { today, t });
    expect(check.window.state).toBe("passed");
    expect(check.refundBy).toBeNull();
    expect(check.rights?.endsOn).toBe("2028-11-01");
  });
  it("shows only the safe 14 days while the order date is missing", () => {
    const ikea = toPublicShop({ ...row, return_window_days: 365, return_window_basis: "order" });
    const without = checkDeadline(ikea, entries, { today, t });
    expect(without).toMatchObject({ orderDateMissing: true });
    expect(without.window.deadline).toBe("2026-12-29");
    const withDate = checkDeadline(ikea, { ...entries, orderedOn: "2026-12-10" }, { today, t });
    expect(withDate).toMatchObject({ orderDateMissing: false });
    expect(withDate.window.deadline).toBe("2027-12-10");
  });
  it("uses an extension only for orders inside its dates", () => {
    const shop = toPublicShop({ ...row, special: [extension] });
    const at = (orderedOn: string) =>
      checkDeadline(shop, { deliveredOn: "2026-11-20", orderedOn, fromBusiness: null }, { today, t }).window.deadline;
    expect(at("2026-11-15")).toBe("2026-12-31");
    expect(at("2026-10-20")).toBe("2026-12-20");
  });
  it("asks for the order day only when it can change the answer", () => {
    const shop = toPublicShop({ ...row, special: [extension] });
    // 15 November plus 30 days ends before the extension, 5 December plus 30 days ends after it.
    expect(orderDayMatters(shop, "2026-11-15", today)).toBe(true);
    expect(orderDayMatters(shop, "2026-12-05", today)).toBe(false);
    expect(checkDeadline(shop, { ...entries, deliveredOn: "2026-12-05" }, { today, t })).toMatchObject({
      orderDateMissing: false,
      window: { deadline: "2027-01-04" },
    });
  });
  it("gives no date for private sellers", () => {
    const vinted = toPublicShop({ ...row, return_window_days: null, sellers: "private" });
    expect(checkDeadline(vinted, { ...entries, fromBusiness: false }, { today, t })).toMatchObject({
      window: { deadline: null },
      legalUntil: null,
      refundBy: null,
      rights: null,
    });
    expect(checkDeadline(vinted, { ...entries, fromBusiness: true }, { today, t }).window.deadline).toBe("2026-12-29");
  });
  it("names what is wrong with the days", () => {
    expect(entryProblem("", "", today)).toBe("delivered");
    expect(entryProblem("2026-02-30", "", today)).toBe("delivered");
    expect(entryProblem("2026-12-28", "", today)).toBe("future");
    expect(entryProblem("2020-01-01", "", today)).toBe("old");
    expect(entryProblem("2026-12-20", "2026-12-21", today)).toBe("order");
    expect(entryProblem("2026-12-20", "2026-12-20", today)).toBe("none");
  });
  it("takes only days and known words from the address", () => {
    expect(readStart({ shop: "zalando", delivered: "2026-12-01", seller: "business" }, today)).toEqual({
      shop: "zalando",
      delivered: "2026-12-01",
      ordered: "",
      seller: "business",
    });
    expect(readStart({ shop: "<b>", delivered: "soon", ordered: ["x"], seller: "me" }, today)).toEqual({
      shop: "",
      delivered: today,
      ordered: "",
      seller: "",
    });
  });
  it("places days on the drawing with today in the middle", () => {
    expect(position(today, today)).toBe(50);
    expect(position("2026-11-15", today)).toBe(0);
    expect(position("2028-12-15", today)).toBe(100);
    expect(isVisible("2027-02-07", today)).toBe(true);
    expect(isVisible("2027-02-08", today)).toBe(false);
  });
});

describe("addresses for visitors", () => {
  it("exist in both languages", () => {
    for (const [german, english] of [
      ["/rueckgabefrist", "/en/return-deadline"],
      ["/rueckgabefrist/c-and-a", "/en/return-deadline/c-and-a"],
      ["/impressum", "/en/legal-notice"],
      ["/kontakt", "/en/contact"],
    ] as const) {
      expect(localPath(german, "en")).toBe(english);
      expect(readPublicPath(german)).toEqual({ path: german, language: "de" });
      expect(readPublicPath(english)).toEqual({ path: german, language: "en" });
    }
    expect(languageAlternates("/rueckgabefrist/otto", "de")).toMatchObject({
      canonical: "/rueckgabefrist/otto",
      languages: { en: "/en/return-deadline/otto" },
    });
  });
  it("know nothing else below a shop", () => {
    for (const path of ["/rueckgabefrist/a/b", "/rueckgabefrist/A", "/en/rueckgabefrist", "/rueckgabefrist/"])
      expect(readPublicPath(path), path).toBeNull();
  });
  it("ask for a login in every folder of the app and nowhere else", () => {
    const areas = readdirSync("src/app/(app)", { withFileTypes: true }).filter((f) => f.isDirectory());
    expect(areas.length).toBeGreaterThan(5);
    for (const { name } of areas) expect(needsLogin(`/${name}/x`), name).toBe(true);
    for (const area of PRIVATE_AREAS)
      expect(
        ["", "(app)/", "(auth)/"].some((group) => existsSync(`src/app/${group}${area}`)),
        area,
      ).toBe(true);
    expect(needsLogin("/no-such-page")).toBe(false);
    expect(needsLogin("/")).toBe(false);
  });
});

describe("operator", () => {
  const full = {
    OPERATOR_NAME: "Erika Berg",
    OPERATOR_ADDRESS: "Hauptstr. 1; 10115 Berlin",
    OPERATOR_EMAIL: "hallo@ownly.test",
  };
  it("is complete with name, address and email", () => {
    expect(getOperator(full)).toMatchObject({ address: ["Hauptstr. 1", "10115 Berlin"], phone: null, missing: [] });
  });
  it("names what is missing and does not accept placeholders", () => {
    expect(missingOperatorVariables({})).toEqual(["OPERATOR_NAME", "OPERATOR_ADDRESS", "OPERATOR_EMAIL"]);
    expect(missingOperatorVariables({ ...full, OPERATOR_NAME: "Max Mustermann" })).toEqual(["OPERATOR_NAME"]);
    expect(missingOperatorVariables({ ...full, OPERATOR_EMAIL: "me@example.com" })).toEqual(["OPERATOR_EMAIL"]);
    expect(missingOperatorVariables({ ...full, OPERATOR_EMAIL: "no address" })).toEqual(["OPERATOR_EMAIL"]);
    expect(missingOperatorVariables({ ...full, OPERATOR_ADDRESS: "Berlin" })).toEqual(["OPERATOR_ADDRESS"]);
  });
});
