import { describe, expect, it } from "vitest";
import {
  mailLink,
  quotesTheLaw,
  refundLetter,
  suggestedReplyBy,
  writeLetter,
  type LetterFacts,
  type LetterKind,
} from "@/features/returns/letters";

const KINDS: LetterKind[] = ["withdrawal", "refund", "reminder", "missing", "defect", "short"];
const least: LetterFacts = { products: [{ name: "Jacke", quantity: 1 }], currency: "EUR" };
const all: LetterFacts = {
  products: [
    { name: "Jacke", quantity: 1 },
    { name: "Hose [[blau]] {name}", quantity: 2 },
  ],
  currency: "EUR",
  orderNumber: "A-1",
  orderedOn: "2026-11-02",
  deliveredOn: "2026-11-05",
  declaredOn: "2026-11-10",
  sentOn: "2026-11-11",
  askedOn: "2026-11-30",
  receivedOn: "2026-12-01",
  expectedOn: "2026-11-06",
  noticedOn: "2026-12-05",
  replyBy: "2027-01-11",
  expectedMinor: 123450,
  receivedMinor: 100000,
  parcel: "DHL 123",
  lastStatus: "In Zustellung",
  defect: "Der Reißverschluss\nklemmt",
  photos: true,
  name: "Kim Beispiel",
  address: "Weg 1, 10115 Berlin",
  law: true,
};

describe("letters", () => {
  it("never show a gap, a bracket or an empty value, with few and with all facts", () => {
    for (const kind of KINDS)
      for (const language of ["de", "en"] as const) {
        const few = writeLetter(kind, language, least);
        expect(`${few.subject}\n${few.body}`, kind).not.toMatch(/null|undefined|NaN|\[\[|\]\]|\{|\}|\n\n\n/);
        expect(few.subject).not.toMatch(/\n/);
        const full = writeLetter(kind, language, { ...all, products: [all.products[0]!] });
        expect(`${full.subject}\n${full.body}`, kind).not.toMatch(/null|undefined|NaN|\[\[|\]\]|\{|\}|\n\n\n/);
        expect(full.body.endsWith("Kim Beispiel")).toBe(true);
      }
  });
  it("write dates and amounts in the language of the letter", () => {
    const german = writeLetter("short", "de", all).body;
    expect(german).toContain("1.234,50");
    expect(german).toContain("vom 11. November 2026");
    expect(german).toMatch(/Es fehlen 234,50/);
    const english = writeLetter("short", "en", all).body;
    expect(english).toContain("€1,234.50");
    expect(english).toContain("by 11 January 2027");
  });
  it("keep product names and the person's words as plain text on one line", () => {
    expect(writeLetter("withdrawal", "de", all).body).toContain("- 2 x Hose [[blau]] {name}");
    expect(writeLetter("defect", "de", all).body).toContain("Mangel: Der Reißverschluss klemmt");
  });
  it("name no day for a defect that the person did not enter", () => {
    const undated = { ...all, noticedOn: null };
    expect(writeLetter("defect", "de", undated).body).toContain(
      "Es besteht folgender Mangel: Der Reißverschluss klemmt",
    );
    expect(writeLetter("defect", "de", undated).body).not.toContain("Seit dem");
    expect(writeLetter("defect", "de", all).body).not.toContain("Es besteht folgender Mangel");
  });
  it("say plainly that the contract is withdrawn", () => {
    expect(writeLetter("withdrawal", "de", all).body).toContain("hiermit widerrufe ich");
    expect(writeLetter("withdrawal", "de", all).subject).toBe("Widerruf der Bestellung A-1");
    expect(writeLetter("withdrawal", "de", least).subject).toBe("Widerruf");
  });
  it("quote the law only for a withdrawal in time in Germany, after both periods", () => {
    const base = {
      country: "DE",
      declaredOn: "2026-11-10",
      sentOn: "2026-11-11",
      withdrawalUntil: "2026-11-19",
      today: "2026-11-26",
    };
    expect(quotesTheLaw(base)).toBe(true);
    expect(quotesTheLaw({ ...base, today: "2026-11-25" })).toBe(false);
    expect(quotesTheLaw({ ...base, declaredOn: "2026-11-20" })).toBe(false);
    expect(quotesTheLaw({ ...base, declaredOn: null })).toBe(false);
    expect(quotesTheLaw({ ...base, country: "AT" })).toBe(false);
    expect(writeLetter("reminder", "de", all).body).toContain("§ 357 BGB");
    expect(writeLetter("reminder", "de", { ...all, law: false }).body).not.toContain("BGB");
  });
  it("fit where the money stands", () => {
    const record = (status: string, receivedMinor: number, askedOn: string | null = null) =>
      refundLetter({ status, askedOn, refund: { expectedMinor: 5000, receivedMinor } });
    expect(record("shipped", 0)).toBe("refund");
    expect(record("shipped", 0, "2026-12-01")).toBe("reminder");
    expect(record("refund_pending", 4000)).toBe("short");
    expect(record("refunded", 5000)).toBeNull();
    expect(record("initiated", 0)).toBeNull();
  });
  it("suggest a working day and open the person's own mail program", () => {
    expect(suggestedReplyBy("2026-12-18", "DE")).toBe("2027-01-04");
    const link = mailLink({ subject: "Rückgabe & mehr", body: "Zeile 1\nZeile 2" });
    expect(link).toBe("mailto:?subject=R%C3%BCckgabe%20%26%20mehr&body=Zeile%201%0D%0AZeile%202");
    expect(mailLink({ subject: "a", body: "b" }, "shop+x@example.com")).toBe(
      "mailto:shop%2Bx@example.com?subject=a&body=b",
    );
  });
});
