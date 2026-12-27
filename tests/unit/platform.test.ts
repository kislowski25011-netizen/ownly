import { describe, expect, it, vi } from "vitest";
import { translator } from "@/i18n/translate";
import { excerpt, markWords, readKind, readYear, whyFound } from "@/features/search/match";
import { readAiLimits, takeAiCall } from "@/lib/ai/limits";
import { contentPolicy } from "@/lib/content-policy";
import { isSignedOut, SignedOutError } from "@/lib/signed-out";
import { safeNextPath } from "@/lib/utils";

describe("where a login may lead", () => {
  it.each([
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r/evil.example",
    "//",
    "//evil.example",
    "/\\evil",
    "/..//evil.example",
    "/./\t/evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "",
    null,
    ["/orders"],
  ])("refuses %j", (value) => expect(safeNextPath(value)).toBe("/overview"));
  it.each(["/orders", "/orders?q=a%20b#x", "/orders/new?from=/documents", "/orders?next=https://a.example"])(
    "keeps %s",
    (value) => expect(safeNextPath(value)).toBe(value),
  );
});

describe("script policy", () => {
  const policy = contentPolicy({ files: "https://files.example", nonce: "abc" });
  const rule = (name: string) => policy.split("; ").find((r) => r.startsWith(`${name} `));
  it("trusts only scripts with the nonce of this answer", () => {
    expect(rule("script-src")).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(rule("worker-src")).toBe("worker-src 'self'");
    expect(rule("base-uri")).toBe("base-uri 'none'");
  });
  it("has no loophole without a nonce either", () => {
    expect(contentPolicy({ files: "https://files.example" })).not.toMatch(/script-src[^;]*unsafe/);
  });
});

it("recognises an ended session by its digest, because the browser gets nothing else", () => {
  expect(isSignedOut(new SignedOutError())).toBe(true);
  expect(isSignedOut(Object.assign(new Error("hidden"), { digest: "SIGNED_OUT" }))).toBe(true);
  for (const other of [new Error("x"), null, "SIGNED_OUT", { digest: "123" }]) expect(isSignedOut(other)).toBe(false);
});

describe("daily limits for AI", () => {
  it("come from the environment and never mean unlimited by mistake", () => {
    expect(readAiLimits({})).toEqual({ perPerson: 20, total: 200 });
    expect(readAiLimits({ OWNLY_AI_DAILY_PER_PERSON: "5", OWNLY_AI_DAILY_TOTAL: "0" })).toEqual({
      perPerson: 5,
      total: 0,
    });
    for (const odd of ["", "-1", "unlimited", "1e9", "12.5"])
      expect(readAiLimits({ OWNLY_AI_DAILY_PER_PERSON: odd, OWNLY_AI_DAILY_TOTAL: odd })).toEqual({
        perPerson: 20,
        total: 200,
      });
    expect(readAiLimits({ OWNLY_AI_DAILY_PER_PERSON: "9999" }).perPerson).toBe(50);
  });
  it("say no when the database cannot be asked", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = (answer: object) => ({ rpc: async () => answer }) as never;
    expect(await takeAiCall(db({ data: null, error: { code: "57P01" } }))).toBe("service");
    expect(await takeAiCall(db({ data: "ok", error: null }))).toBe("ok");
    expect(await takeAiCall(db({ data: "person", error: null }))).toBe("person");
    quiet.mockRestore();
  });
});

describe("search", () => {
  const t = translator("de");
  it("says where a word was found when the line does not show it", () => {
    const places = [
      { label: "Product" as const, text: "Schraubenset" },
      { label: "Note" as const, text: "Geschenk für Oma" },
    ];
    expect(whyFound("obi oma", ["Akku-Bohrschrauber", "OBI, 12. Nov. 2025"], places, t)).toBe(
      "Notiz: Geschenk für Oma",
    );
    expect(whyFound("obi 2025", ["Akku-Bohrschrauber", "OBI, 12. Nov. 2025"], places, t)).toBeNull();
  });
  it("shortens a long note around the word", () => {
    const note = `${"Text davor ".repeat(12)}Schlüssel im Karton ${"und danach ".repeat(12)}`;
    const short = excerpt(note, "schlüssel");
    expect(short).toContain("Schlüssel");
    expect(short.length).toBeLessThan(75);
  });
  it("understands kinds of files and years", () => {
    expect(readKind("Rechnung Bohrschrauber")).toEqual({ kind: "invoice", query: "bohrschrauber" });
    expect(readKind("Garantie")).toEqual({ kind: "warranty", query: "" });
    expect(readKind("Bohrschrauber")).toBeNull();
    expect(readYear("Rechnung 2025")).toBe("2025");
    expect(readYear("Lampe 1999")).toBeNull();
  });
  it("marks the words without reading them as a pattern", () => {
    expect(markWords("Lampe (weiß)", "(weiß)").filter((p) => p.found)).toEqual([{ text: "(weiß)", found: true }]);
    expect(markWords("Lampe", "").every((p) => !p.found)).toBe(true);
  });
});
