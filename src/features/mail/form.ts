import { suggestCategory } from "@/features/orders/categories";
import { arrivalOf, emptyItem, type FormState } from "@/features/orders/form-state";
import type { IsoDate } from "@/lib/dates";
import type { Bundle } from "./bundle";

/** The facts of a mail in the order form. What the mail did not say stays empty. */
export function formFromMail(
  { mails, details: d, deliveredOn: day }: Pick<Bundle, "mails" | "details" | "deliveredOn">,
  context: { categories: { id: string; slug: string }[]; currency: string; today: IsoDate },
): FormState {
  const deliveredOn = day ?? "";
  // The parcel was mentioned, or the order is so new that nothing else came yet.
  const onItsWay = mails.some((m) => m.kind === "order" || m.kind === "shipping");
  return {
    retailerName: d.shop ?? "",
    // An order mail says that something was bought. Whether it has arrived since, only the person knows.
    arrival: deliveredOn ? arrivalOf(deliveredOn, context.today) : onItsWay ? "not_yet" : null,
    status: "ordered",
    deliveredOn,
    orderedOn: d.orderedOn ?? "",
    fromBusiness: null,
    items: d.items.length
      ? d.items.map((i, n) => ({
          key: `mail-${n}`,
          name: i.name,
          quantity: String(i.quantity),
          price: i.unitMinor,
          categoryId: context.categories.find((c) => c.slug === suggestCategory(i.name))?.id ?? "",
        }))
      : [emptyItem("first")],
    total: d.total,
    orderNumber: d.orderNumber ?? "",
    currency: d.currency ?? context.currency,
    shipping: d.shipping,
    discount: d.discount,
    returnDeadline: "",
    notes: "",
    tracking: { carrier: d.trackingNumber ? (d.carrier ?? "other") : "", number: d.trackingNumber ?? "" },
  };
}
