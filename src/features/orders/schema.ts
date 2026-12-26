import { z } from "zod";
import { currencyCode, isoDate, minor, optionalDate, optionalText, uuid } from "@/lib/validation";
import { ORDER_STATUSES } from "./status";

export const orderInput = z
  .object({
    retailerName: z.string().trim().min(1, "Enter the shop.").max(80),
    orderNumber: optionalText(80),
    status: z.enum(ORDER_STATUSES),
    orderedOn: isoDate,
    deliveredOn: optionalDate,
    currency: currencyCode,
    shippingMinor: minor,
    discountMinor: minor,
    totalMinor: minor,
    returnDeadline: optionalDate,
    notes: optionalText(4000),
    items: z
      .array(
        z.object({
          id: uuid.optional(),
          name: z.string().trim().min(1, "Name the product.").max(200),
          quantity: z.number().int().min(1, "At least 1.").max(999),
          unitPriceMinor: minor,
          categoryId: z
            .union([z.literal(""), uuid])
            .optional()
            .transform((v) => v || null),
        }),
      )
      .min(1, "Add at least one product.")
      .max(100),
    documentId: uuid.optional(),
    tracking: z.object({ carrier: z.string().min(2).max(40), number: z.string().trim().max(60) }).optional(),
  })
  .superRefine((o, ctx) => {
    if (o.deliveredOn && o.deliveredOn < o.orderedOn)
      ctx.addIssue({ code: "custom", path: ["deliveredOn"], message: "Delivery cannot be before the order." });
    if (o.returnDeadline && o.returnDeadline < o.orderedOn)
      ctx.addIssue({ code: "custom", path: ["returnDeadline"], message: "The deadline cannot be before the order." });
    if (o.status === "delivered" && !o.deliveredOn)
      ctx.addIssue({
        code: "custom",
        path: ["deliveredOn"],
        message: "Add the delivery date. The return window depends on it.",
      });
  });

export type OrderInput = z.input<typeof orderInput>;
