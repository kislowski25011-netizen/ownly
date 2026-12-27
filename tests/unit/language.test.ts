import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectIntent } from "@/features/assistant/builtin";
import { localPath, preferredLanguage, readPublicPath } from "@/i18n/config";
import { areas, de } from "@/i18n/de";
import { translator } from "@/i18n/translate";
import { databaseError } from "@/lib/action-result";
import { formatMoney } from "@/lib/money";

const gaps = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

describe("German texts", () => {
  it("stand in one area file only", () => {
    const keys = Object.values(areas).flatMap((area) => Object.keys(area));
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });
  it("fill the same gaps as the English ones", () => {
    for (const [english, german] of Object.entries(de))
      expect(new Set(gaps(german)), english).toEqual(new Set(gaps(english)));
  });
  it("address people with du", () => {
    const formal = Object.values(de).filter((text) => /\b(Ihre?[nmrs]?|Ihnen)\b(?! (Status|Verlauf))/.test(text));
    expect(formal).toEqual([]);
  });
  it("cover every rule the database can report", () => {
    const sql = readdirSync("supabase/migrations").map((f) => readFileSync(`supabase/migrations/${f}`, "utf8"));
    // These are only reachable by calling the database directly, never from a form.
    const internal =
      /^(not signed in|order not found|return not found|shop not found|unknown |send 1 to 24|return cannot move|amount and day are needed)/;
    const rules = sql.flatMap((s) => [...s.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]!));
    expect(rules.length).toBeGreaterThan(5);
    for (const rule of rules.filter((r) => !internal.test(r))) {
      const result = databaseError({ code: "P0001", message: rule }, "Not saved");
      expect(result.error, rule).not.toBe("Not saved");
    }
  });
  it("offer questions the assistant understands without AI", () => {
    const t = translator("de");
    const kind = (question: string) => detectIntent(question).kind;
    expect(kind(t("Where is my latest order?"))).toBe("latest_order");
    expect(kind(t("What can I still return?"))).toBe("returnable");
    expect(kind(t("Which refunds are still open?"))).toBe("open_refunds");
    expect(kind(t("How much did I spend this month?"))).toBe("spending");
    expect(detectIntent(t("Find my invoice for headphones"))).toEqual({ kind: "documents", query: "kopfhörer" });
  });
});

describe("translator", () => {
  it("fills gaps, counts and hides notes", () => {
    expect(translator("de").count(1, "1 order", "{n} orders")).toBe("1 Bestellung");
    expect(translator("de").count(3, "1 order", "{n} orders")).toBe("3 Bestellungen");
    expect(translator("en")("Open||not finished")).toBe("Open");
  });
  it("passes unknown text through, also when it is named like a built-in property", () => {
    expect(translator("de").known("Kaffeebar")).toBe("Kaffeebar");
    expect(translator("de").known("constructor")).toBe("constructor");
  });
  it("keeps the number notation of the country when the language is English", () => {
    expect(formatMoney(129900, "EUR", "en-DE")).toContain("1.299,00");
    expect(formatMoney(129900, "EUR", "de-DE")).toContain("1.299,00");
  });
});

describe("choice of language", () => {
  it.each([
    [null, "de"],
    ["*", "de"],
    ["de-AT,en;q=0.8", "de"],
    ["en-GB,de;q=0.5", "en"],
    ["fr-FR,de;q=0.5", "de"],
    ["pl-PL", "en"],
    ["de;q=0, en", "en"],
  ] as const)("%s", (header, language) => expect(preferredLanguage(header)).toBe(language));
  it("knows the public addresses in both languages", () => {
    expect(readPublicPath("/en/privacy")).toEqual({ path: "/privacy", language: "en" });
    expect(readPublicPath("/en/overview")).toBeNull();
    expect(localPath("/", "en")).toBe("/en");
  });
});
