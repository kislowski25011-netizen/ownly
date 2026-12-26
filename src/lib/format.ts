import { type IsoDate, type Month } from "./dates";

/** Locale decides notation (order, separators). The interface language is English for now, so month names are too. */
const language = (locale: string) => (locale.startsWith("en") ? locale : "en-GB");

export const formatDate = (date: IsoDate, locale = "de-DE") =>
  new Intl.DateTimeFormat(language(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
export const formatDay = (date: IsoDate, locale = "de-DE") =>
  new Intl.DateTimeFormat(language(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
export const formatMonth = (month: Month, style: "long" | "short" = "long", locale = "de-DE") =>
  new Intl.DateTimeFormat(
    language(locale),
    style === "long" ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "short", timeZone: "UTC" },
  ).format(new Date(`${month}-01T00:00:00Z`));
export const formatDateTime = (iso: string, timezone: string, locale = "de-DE") =>
  new Intl.DateTimeFormat(language(locale), {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: timezone,
  }).format(new Date(iso));
export const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
