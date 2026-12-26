/**
 * Calendar dates are plain "YYYY-MM-DD" strings everywhere. They have no time zone, which avoids the
 * classic bug where a deadline moves by a day. "Today" is always computed in the user's own time zone.
 */
export type IsoDate = string;

const toUtc = (date: IsoDate) => {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number): IsoDate => new Date(ms).toISOString().slice(0, 10);
const DAY = 86_400_000;

export function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(toUtc(value)) && fromUtc(toUtc(value)) === value;
}

export function todayIn(timezone: string, now = new Date()): IsoDate {
  const format = (timeZone: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return format(timezone);
  } catch {
    return format("Europe/Berlin");
  }
}

export const addDays = (date: IsoDate, days: number): IsoDate => fromUtc(toUtc(date) + days * DAY);
export const daysBetween = (from: IsoDate, to: IsoDate) => Math.round((toUtc(to) - toUtc(from)) / DAY);

export function addMonths(date: IsoDate, months: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
}

/** A month is written "YYYY-MM". */
export type Month = string;
export const monthOf = (date: IsoDate): Month => date.slice(0, 7);
export const isMonth = (value: unknown): value is Month =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
export function monthRange(month: Month) {
  const start = `${month}-01`;
  return { start, end: addDays(addMonths(start, 1), -1) };
}
export const shiftMonth = (month: Month, by: number): Month => monthOf(addMonths(`${month}-01`, by));
