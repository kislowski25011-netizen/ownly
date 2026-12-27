import { describe, expect, it } from "vitest";
import { calendarFile } from "@/features/reminders/calendar-file";

const entry = {
  uid: "return-window-1@ownly-ai",
  title: "Rückgabefrist endet: Jacke; blau, groß",
  description: "Zeile 1\nZeile 2 \\ Ende",
  url: "https://ownly.example/orders/1",
  on: "2026-12-31",
  alarmDays: 5,
};
const now = new Date("2026-12-27T10:20:30.123Z");
const lines = (file: string) => file.replace(/\r\n /g, "").split("\r\n");

describe("calendar file", () => {
  it("is one all-day entry with an alarm at nine in the morning", () => {
    const file = lines(calendarFile(entry, now));
    expect(file).toEqual(
      expect.arrayContaining([
        "UID:return-window-1@ownly-ai",
        "DTSTAMP:20261227T102030Z",
        "DTSTART;VALUE=DATE:20261231",
        "DTEND;VALUE=DATE:20270101",
        "TRIGGER:-P4DT15H",
      ]),
    );
    const alarm = (alarmDays: number) =>
      lines(calendarFile({ ...entry, alarmDays }, now)).find((l) => l.startsWith("TRIGGER"));
    expect(alarm(1)).toBe("TRIGGER:-PT15H");
    expect(alarm(0)).toBe("TRIGGER:PT9H");
  });
  it("keeps special characters as text, so nothing can add a line of its own", () => {
    const file = lines(calendarFile({ ...entry, title: "Jacke\r\nATTENDEE:mailto:x@example.com; a, b" }, now));
    expect(file).toContain("SUMMARY:Jacke ATTENDEE:mailto:x@example.com\\; a\\, b");
    expect(file.some((l) => l.startsWith("ATTENDEE"))).toBe(false);
    expect(lines(calendarFile(entry, now))).toContain("DESCRIPTION:Zeile 1\\nZeile 2 \\\\ Ende");
  });
  it("folds long lines at 75 bytes without cutting a character", () => {
    const file = calendarFile({ ...entry, title: "Ä".repeat(120) + "👟".repeat(20) }, now);
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(lines(file)).toContain(`SUMMARY:${"Ä".repeat(120)}${"👟".repeat(20)}`);
    expect(file).not.toContain("�");
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
