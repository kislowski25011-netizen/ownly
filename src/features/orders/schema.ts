import { z } from "zod";
import { message } from "@/i18n/translate";
import { addDays, todayIn } from "@/lib/dates";
import { currencyCode, minor, optionalDate, optionalText, uuid } from "@/lib/validation";
import { ORDER_STATUSES } from "./status";

const EARLIEST = "2000-01-01";

export const orderInput = z
  .object({
    retailerName: z.string().trim().min(1, "Enter the shop.").max(80),
    orderNumber: optionalText(80),
    status: z.enum(ORDER_STATUSES, message("Choose whether it has arrived.")),
    /** Empty when the person does not know it. It is never filled in for them. */
    orderedOn: optionalDate,
    deliveredOn: optionalDate,
    currency: currencyCode,
    shippingMinor: minor,
    discountMinor: minor,
    totalMinor: z.number(message("Enter what you paid.")).pipe(minor),
    returnDeadline: optionalDate,
    notes: optionalText(4000),
    /** Only asked where private people sell as well. */
    fromBusiness: z.boolean().nullable().optional(),
    items: z
      .array(
        z.object({
          id: uuid.optional(),
          name: z.string().trim().min(1, "Name the product.").max(200),
          quantity: z.number().int().min(1, "At least 1.").max(999),
          /** Null: the price of this one product is not known. */
          unitPriceMinor: minor.nullable(),
          categoryId: z
            .union([z.literal(""), uuid])
            .optional()
            .transform((v) => v || null),
        }),
      )
      .min(1, "Add at least one product.")
      .max(100),
    documentId: uuid.optional(),
    /** The waiting email this order was made from. It is removed after saving. */
    mailId: uuid.optional(),
    /** The details were read from a file that is uploaded after saving. */
    fromFile: z.boolean().optional(),
    tracking: z.object({ carrier: z.string().min(2).max(40), number: z.string().trim().max(60) }).optional(),
    requestId: uuid.optional(),
    /** The version the person started from. Saving is refused when it has changed since. */
    seenUpdatedAt: z.string().max(40).optional(),
  })
  .superRefine((o, ctx) => {
    const problem = (path: string, text: string) => ctx.addIssue({ code: "custom", path: [path], message: text });
    // The server does not know the person's time zone here, and in the east the day starts earlier.
    const latest = addDays(todayIn("UTC"), 1);
    let plausible = true;
    for (const [path, date, end] of [
      ["orderedOn", o.orderedOn, latest],
      ["deliveredOn", o.deliveredOn, latest],
      // Some shops take things back for years, none for ten.
      ["returnDeadline", o.returnDeadline, addDays(latest, 3650)],
    ] as const) {
      if (!date) continue;
      if (date < EARLIEST) problem(path, message("Check the year."));
      else if (date > end)
        problem(
          path,
          path === "returnDeadline"
            ? message("Check the year.")
            : message("This day is in the future. Check the date."),
        );
      else continue;
      plausible = false;
    }
    if (o.status === "delivered" && !o.deliveredOn)
      problem("deliveredOn", message("Add the delivery date. The return window depends on it."));
    if (o.status !== "delivered" && o.status !== undefined && !o.orderedOn)
      problem("orderedOn", message("Add the day you ordered. It is in the order confirmation."));
    if (!plausible) return;
    if (o.deliveredOn && o.orderedOn && o.deliveredOn < o.orderedOn)
      problem("orderedOn", message("This is after the delivery. Check both dates."));
    const start = o.orderedOn ?? o.deliveredOn;
    if (o.returnDeadline && start && o.returnDeadline < start)
      problem("returnDeadline", message("The deadline cannot be before the order."));
  })
  // The database needs a day to sort by. The delivery date stands in for it and is marked as such.
  .transform((o) => ({ ...o, orderedOn: (o.orderedOn ?? o.deliveredOn)!, orderedOnKnown: o.orderedOn !== null }));

export type OrderInput = z.input<typeof orderInput>;
