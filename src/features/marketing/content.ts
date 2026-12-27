import type { PlainMessage } from "@/i18n/translate";

export const FAQ: { q: PlainMessage; a: PlainMessage }[] = [
  {
    q: "Do I have to connect my inbox?",
    a: "No. You add orders yourself and attach the invoice if you like. OWNLY AI doesn't read your inbox.",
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
    a: "It is meant to answer free questions and read invoices for you. It isn't connected yet. When it is, it stays off until you allow it, and you check everything before it is saved.",
  },
  {
    q: "What does it cost?",
    a: "Nothing right now. If there is ever a paid plan, we'll ask you first. Nothing is charged automatically.",
  },
  {
    q: "Can I leave with my data?",
    a: "Yes. You can download your records as a file and delete your account in Settings. Deleting removes your orders and files.",
  },
];
