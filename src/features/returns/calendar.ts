import { addDays, type IsoDate } from "@/lib/dates";

/** Gregorian Easter, needed for the holidays that move with it. */
function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 19 * l) / 433);
  const month = Math.floor((h + l - 7 * m + 90) / 25);
  const day = (h + l - 7 * m + 33 * month + 19) % 32;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const FIXED = ["01-01", "05-01", "10-03", "12-25", "12-26"];
/** Good Friday, Easter Monday, Ascension Day, Whit Monday, in days from Easter Sunday. */
const MOVING = [-2, 1, 39, 50];

/** Holidays in all of Germany only. A holiday of one state is left out, so a deadline is never shown too late. */
export function isGermanHoliday(date: IsoDate) {
  if (FIXED.includes(date.slice(5))) return true;
  const easter = easterSunday(Number(date.slice(0, 4)));
  return MOVING.some((n) => addDays(easter, n) === date);
}

/** § 193 BGB: a last day on a Saturday, Sunday or public holiday moves to the next working day. */
export function lastWorkingDay(date: IsoDate, country: string): IsoDate {
  if (country !== "DE") return date;
  let day = date;
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) || isGermanHoliday(day)) day = addDays(day, 1);
  return day;
}
