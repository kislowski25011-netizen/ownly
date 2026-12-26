import { type IsoDate, type Month } from "./dates";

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
export const formatDay = (date: IsoDate, locale: string) =>
  new Intl.DateTimeFormat(dateLocale(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(utc(date));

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
