import { z } from "zod";
import { message } from "@/i18n/translate";
import { addDays, isIsoDate } from "./dates";

export const isoDate = z.string().refine(isIsoDate, "Enter a valid date.");
export const optionalDate = z
  .union([z.literal(""), isoDate])
  .optional()
  .transform((v) => v || null);
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, message("This text is too long."))
    .optional()
    .transform((v) => v || null);
export const currencyCode = z.string().regex(/^[A-Z]{3}$/, "Use a three-letter currency code.");
export const minor = z.number().int().min(0, "Enter an amount.").max(100_000_000_000);
export const uuid = z.uuid();
/** A step that happened. One day of tolerance, because the server does not know where the person is. */
export const pastDay = z.iso
  .date("Enter a valid date.")
  .refine((d) => d <= addDays(new Date().toISOString().slice(0, 10), 1), "This day has not happened yet.");
