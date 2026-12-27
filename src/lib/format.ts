import { daysBetween, type IsoDate, type Month } from "./dates";

/**
 * A locale here is language plus country, such as "en-DE": the language names the months, the country decides how
 * numbers are written (see money.ts). English dates always use the European order.
 */
const dateLocale = (locale: string) => (locale.startsWith("de") ? locale : "en-GB");
const utc = (date: IsoDate) => new Date(`${date}T00:00:00Z`);

export const formatDate = (date: IsoDate, locale: string) =>
  new Intl.DateTimeFormat(dateLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(utc(date));
/** Without a year the date is read as this year, so pass today wherever another year is possible. */
export const formatDay = (date: IsoDate, locale: string, today?: IsoDate) =>
  today && today.slice(0, 4) !== date.slice(0, 4)
    ? formatDate(date, locale)
    : new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(
        utc(date),
      );
/** For the one date that matters on a page: "Thursday, 31 December", with the year when it is another one. */
export const formatWeekday = (date: IsoDate, locale: string, today: IsoDate) =>
  new Intl.DateTimeFormat(dateLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(today.slice(0, 4) !== date.slice(0, 4) ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(utc(date));

/** A day this close is easier to place by its weekday: "Wed, 30 Dec". Further away it is "14 Jan", with a year if needed. */
export const formatNear = (date: IsoDate, locale: string, today: IsoDate) =>
  Math.abs(daysBetween(today, date)) > 6
    ? formatDay(date, locale, today)
    : `${new Intl.DateTimeFormat(dateLocale(locale), { weekday: "short", timeZone: "UTC" }).format(utc(date)).replace(".", "")}, ${formatDay(date, locale, today)}`;
/** Only the name of the day, for a date within the next six days. */
export const formatWeekdayName = (date: IsoDate, locale: string) =>
  new Intl.DateTimeFormat(dateLocale(locale), { weekday: "long", timeZone: "UTC" }).format(utc(date));
/** "14 January" in a sentence, with the year when it is another one. */
export const formatLongDay = (date: IsoDate, locale: string, today: IsoDate) =>
  new Intl.DateTimeFormat(dateLocale(locale), {
    day: "numeric",
    month: "long",
    ...(today.slice(0, 4) !== date.slice(0, 4) ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(utc(date));

const MONTH_STYLES = {
  long: { month: "long", year: "numeric" },
  name: { month: "long" },
  short: { month: "short" },
  "short-year": { month: "short", year: "numeric" },
} as const;
export const formatMonth = (month: Month, style: keyof typeof MONTH_STYLES, locale: string) =>
  new Intl.DateTimeFormat(dateLocale(locale), { ...MONTH_STYLES[style], timeZone: "UTC" }).format(utc(`${month}-01`));
export const formatDateTime = (iso: string, timezone: string, locale: string) =>
  new Intl.DateTimeFormat(dateLocale(locale), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
export const formatBytes = (bytes: number, locale: string) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${new Intl.NumberFormat(dateLocale(locale), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
