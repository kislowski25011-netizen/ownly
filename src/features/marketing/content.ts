import type { Message, PlainMessage } from "@/i18n/translate";

type WithDays = Extract<Message, "{n} days from delivery" | "{n} days from the order" | "{n} days from dispatch">;
/** From which day a shop counts, by the value in the catalogue. */
export const COUNTED_FROM: Record<string, WithDays> = {
  delivery: "{n} days from delivery",
  order: "{n} days from the order",
  dispatch: "{n} days from dispatch",
};
type Lead = Extract<
  Message,
  | "You can usually send online orders back to {shop} within {n} days of delivery."
  | "You can usually send online orders back to {shop} within {n} days of ordering."
  | "You can usually send online orders back to {shop} within {n} days of dispatch."
>;
export const SHOP_LEAD: Record<string, Lead> = {
  delivery: "You can usually send online orders back to {shop} within {n} days of delivery.",
  order: "You can usually send online orders back to {shop} within {n} days of ordering.",
  dispatch: "You can usually send online orders back to {shop} within {n} days of dispatch.",
};

type Question = { q: PlainMessage; a: PlainMessage };
/** What the AI answer says depends on this server, so it cannot go out of date when a key is added. */
export const questions = (aiConnected: boolean): Question[] => [
  {
    q: "Do I have to connect my inbox?",
    a: "No. You add orders yourself, or you paste the order email. OWNLY AI doesn't read your inbox.",
  },
  {
    q: "Do I have to type everything?",
    a: "Not everything. Choose the invoice as a PDF or paste the order email, and OWNLY AI fills in what it recognises. This happens on your device, without AI. You check it before you save.",
  },
  {
    q: "How does OWNLY AI know my return deadline?",
    a: "You enter the shop's date, or OWNLY AI estimates it: from the shop's usual period or the 14-day withdrawal period that usually applies online in the EU. Estimates are always marked. If in doubt, check with the shop.",
  },
  {
    q: "Does OWNLY AI get my money back for me?",
    a: "No. You return things as usual. OWNLY AI shows you when the money is late and writes the message to the shop. You send it yourself.",
  },
  {
    q: "Can it track parcels live?",
    a: "Not yet. You save the tracking number, OWNLY AI links to the carrier's page, and you set the status yourself.",
  },
  {
    q: "What does the AI do?",
    a: aiConnected
      ? "It answers free questions about your purchases and can read documents. It stays off until you allow it, and you check everything before it is saved. Without it, OWNLY AI answers the common questions itself."
      : "It is meant to answer free questions and read difficult documents. It isn't connected yet. When it is, it stays off until you allow it, and you check everything before it is saved.",
  },
  {
    q: "What does it cost?",
    a: "Nothing right now. If there is ever a paid plan, we'll ask you first. Nothing is charged automatically.",
  },
];

export const OPERATOR_FIELDS: Record<"name" | "address" | "email", PlainMessage> = {
  name: "Name of the person or company that runs it",
  address: "Postal address with street and town",
  email: "Email address for contact",
};
