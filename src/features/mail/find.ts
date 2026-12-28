import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { isCarrierId } from "@/features/tracking/carriers";

const minor = z.number().int().min(0).max(100_000_000_000);
const text = (max: number) => z.string().trim().min(1).max(max);
const day = z.string().refine(isIsoDate);
const items = z
  .array(z.object({ name: text(200), quantity: z.number().int().min(1).max(999), unitMinor: minor }))
  .max(40);
/** The shop's own pictures of the products, under the names the mail gives them. */
const pictures = z
  .array(
    z.object({
      name: text(200),
      link: z
        .string()
        .max(600)
        .refine((url) => URL.canParse(url) && new URL(url).protocol === "https:" && url.startsWith("https://")),
    }),
  )
  .max(40);
/** The only pages where Google lets someone confirm a forwarding address. */
const GOOGLE = ["mail.google.com", "mail-settings.google.com"];
export const isGoogleConfirmation = (url: string) =>
  URL.canParse(url) &&
  new URL(url).protocol === "https:" &&
  GOOGLE.includes(new URL(url).hostname) &&
  !new URL(url).username;

/**
 * The few facts kept from a mail. The mail itself, its subject and its text are never stored. The same check runs when
 * the row is read again, because whoever knows an address can write to it.
 */
export const mailDetails = z.object({
  shop: text(80).nullable().catch(null),
  orderNumber: text(80).nullable().catch(null),
  orderedOn: day.nullable().catch(null),
  /** The day comes from the date of the mail, not from its text. */
  orderedOnMailDay: z.boolean().catch(false),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .nullable()
    .catch(null),
  total: minor.nullable().catch(null),
  shipping: minor.nullable().catch(null),
  discount: minor.nullable().catch(null),
  items: items.catch([]),
  /** Shipping mails list products without a total. They count once another mail about the order proves them. */
  itemsUnproven: z.boolean().catch(false),
  pictures: pictures.catch([]),
  /** What a credit note lists as sent back. */
  returned: items.catch([]),
  /** The day the parcel with the return was handed over. */
  sentBackOn: day.nullable().catch(null),
  /** Paid back, as the mail says it. */
  refund: minor.nullable().catch(null),
  carrier: z.string().refine(isCarrierId).nullable().catch(null),
  trackingNumber: z
    .string()
    .regex(/^[A-Z0-9]{6,40}$/)
    .nullable()
    .catch(null),
  day: day.nullable().catch(null),
  confirmUrl: z.string().max(1000).refine(isGoogleConfirmation).nullable().catch(null),
  confirmCode: z
    .string()
    .regex(/^\d{6,12}$/)
    .nullable()
    .catch(null),
});
export type MailDetails = z.output<typeof mailDetails>;
export const NO_DETAILS: MailDetails = mailDetails.parse({});

/** Everything an order needs is there, so one press is enough. */
export const isComplete = (d: MailDetails) =>
  Boolean(d.shop && d.orderedOn && d.currency && d.items.length) && d.total !== null;
