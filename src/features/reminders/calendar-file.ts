import { addDays, type IsoDate } from "@/lib/dates";

/** RFC 5545, 3.3.11: these characters have a meaning in a calendar text. Everything invisible is dropped. */
const escape = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n]|\p{Cf}/gu, "")
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\n/g, "\\n");

/** RFC 5545, 3.1: at most 75 bytes a line, continued with a space, never in the middle of a character. */
function fold(line: string) {
  const encoder = new TextEncoder();
  const lines = [""];
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 74) {
      lines.push(" ");
      bytes = 1;
    }
    lines[lines.length - 1] += char;
    bytes += size;
  }
  return lines.join("\r\n");
}
const compact = (date: IsoDate) => date.replaceAll("-", "");

export type CalendarEntry = {
  /** Stays the same for one deadline, so adding the file again replaces the entry in calendars that support it. */
  uid: string;
  title: string;
  description: string;
  url: string;
  on: IsoDate;
  /** Days before, at nine in the morning. 0 is the day itself. */
  alarmDays: number;
};

/** One all-day entry with an alarm. A date without a time has no time zone, so it cannot move by a day. */
export function calendarFile(entry: CalendarEntry, now = new Date()) {
  const alarm = entry.alarmDays <= 0 ? "PT9H" : entry.alarmDays === 1 ? "-PT15H" : `-P${entry.alarmDays - 1}DT15H`;
  const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//OWNLY AI//Deadlines//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      `UID:${escape(entry.uid)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(entry.on)}`,
      `DTEND;VALUE=DATE:${compact(addDays(entry.on, 1))}`,
      `SUMMARY:${escape(entry.title.replace(/\s+/g, " "))}`,
      `DESCRIPTION:${escape(entry.description)}`,
      `URL:${entry.url}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(entry.title.replace(/\s+/g, " "))}`,
      `TRIGGER:${alarm}`,
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}
