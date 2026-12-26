import type { PlainMessage } from "@/i18n/translate";

export const FAQ: { q: PlainMessage; a: PlainMessage }[] = [
  {
    q: "Do I have to connect my email?",
    a: "No. You add an order by hand or upload the invoice as PDF or photo. OWNLY AI does not read your inbox, and there is no inbox connection today.",
  },
  {
    q: "How does it know my return deadline?",
    a: "If you enter the shop's date, that date counts. Otherwise OWNLY AI estimates it from the shop's usual period, or from the general 14-day withdrawal period for online purchases in the EU, and marks it as estimated. Check the shop's own terms before you rely on an estimate.",
  },
  {
    q: "Does OWNLY AI send my return or get my refund?",
    a: "No. You return the item with the shop as usual. OWNLY AI keeps the dates, the amount and the parcel number together, tells you when a refund is overdue and drafts a message to the shop for you.",
  },
  {
    q: "Can it track parcels live?",
    a: "It stores tracking numbers and links to the carrier's page for DHL, Hermes, DPD, GLS, UPS and FedEx. Live status is prepared for DHL and only shown when the connection is active. A status you set yourself is always labelled as yours.",
  },
  {
    q: "What does the AI do?",
    a: "It answers questions about your own purchases and can read an invoice so you type less. It is off until you allow it, it cannot change anything, and you check what it read before an order is saved. The rest of the app works without it.",
  },
  {
    q: "What does it cost?",
    a: "Nothing during the early version. There is no paid plan yet. If one comes, you will be asked first and nothing will be charged automatically.",
  },
  {
    q: "Can I leave with my data?",
    a: "Yes. You can download your records as a file and delete your account in Settings. Deleting removes your orders and files.",
  },
];
