export type RefundMessageInput = {
  shop: string;
  orderNumber: string | null;
  products: string[];
  sentOn: string;
  amount: string;
  carrier: string | null;
  trackingNumber: string | null;
  name: string | null;
};

/** A polite reminder the user can copy. It states facts from the record and makes no legal claim. */
export function refundMessage(r: RefundMessageInput, language: "de" | "en"): string {
  const parcel = [r.carrier, r.trackingNumber].filter(Boolean).join(" ");
  return language === "de"
    ? `Guten Tag,

ich habe am ${r.sentOn} folgende Artikel aus ${r.orderNumber ? `der Bestellung ${r.orderNumber}` : "meiner Bestellung"} zurückgeschickt: ${r.products.join(", ")}.${parcel ? `\nSendung: ${parcel}` : ""}

Die Erstattung über ${r.amount} ist bei mir noch nicht eingegangen. Bitte teilen Sie mir mit, wann ich mit der Zahlung rechnen kann.

Vielen Dank und freundliche Grüße${r.name ? `\n${r.name}` : ""}`
    : `Hello,

on ${r.sentOn} I sent back the following from ${r.orderNumber ? `order ${r.orderNumber}` : "my order"}: ${r.products.join(", ")}.${parcel ? `\nParcel: ${parcel}` : ""}

I have not received the refund of ${r.amount} yet. Please let me know when I can expect it.

Thank you and kind regards${r.name ? `\n${r.name}` : ""}`;
}
