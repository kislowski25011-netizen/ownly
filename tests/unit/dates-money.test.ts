import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysBetween, isIsoDate, monthRange, shiftMonth, todayIn } from "@/lib/dates";
import { formatMoney, moneyInputValue, parseMoney } from "@/lib/money";
import { safeNextPath } from "@/lib/utils";

const plain = (s: string) => s.replace(/\s/g, " ");

describe("dates", () => {
  it("uses the user's own day around midnight", () => {
    const now = new Date("2026-06-30T22:30:00Z");
    expect(todayIn("Europe/Berlin", now)).toBe("2026-07-01");
    expect(todayIn("America/New_York", now)).toBe("2026-06-30");
    expect(todayIn("Not/AZone", now)).toBe("2026-07-01");
  });
  it("counts days across a daylight saving change", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });
  it("keeps month ends inside the month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-02-29", 24)).toBe("2026-02-28");
    expect(monthRange("2028-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
  it("rejects dates that do not exist", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isIsoDate("2026-02-28")).toBe(true);
  });
});

describe("money", () => {
  it.each([
    ["1.299,95", 129995],
    ["1,299.95", 129995],
    ["1299.95", 129995],
    ["1299", 129900],
    ["1.299", 129900],
    ["12,5", 1250],
    ["€ 49,95", 4995],
    ["0,10", 10],
    ["1.234.567,89", 123456789],
    ["0", 0],
  ])("reads %s", (text, minor) => expect(parseMoney(text, "EUR")).toBe(minor));
  it.each(["", "abc", "-5", "1,2,3", "12,345,6", "1.2345", "5 €€ or 6", "1e5"])("refuses %s", (text) =>
    expect(parseMoney(text, "EUR")).toBeNull(),
  );
  it("follows the currency's own decimals", () => {
    expect(parseMoney("1,500", "JPY")).toBe(1500);
    expect(parseMoney("12.5", "JPY")).toBeNull();
    expect(plain(formatMoney(129995, "EUR", "de-DE"))).toBe("1.299,95 €");
    expect(formatMoney(129995, "EUR", "en-GB")).toBe("€1,299.95");
  });
  it("shows an input value it can read back", () => {
    for (const minor of [0, 5, 99, 100000, 129995])
      for (const locale of ["de-DE", "en-GB", "de-CH", "sv-SE"])
        expect(parseMoney(moneyInputValue(minor, "EUR", locale), "EUR")).toBe(minor);
  });
});

it("only allows redirects inside the site", () => {
  expect(safeNextPath("/orders?q=1")).toBe("/orders?q=1");
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", null, ""])
    expect(safeNextPath(bad)).toBe("/overview");
});
