import type { Minor } from "@/lib/money";

/** Sum of items plus shipping minus discount. The user can still enter a different total. */
export const suggestedTotal = (o: {
  items: { quantity: number; unitPriceMinor: Minor }[];
  shippingMinor: Minor;
  discountMinor: Minor;
}) => Math.max(0, o.items.reduce((s, i) => s + i.quantity * i.unitPriceMinor, 0) + o.shippingMinor - o.discountMinor);
