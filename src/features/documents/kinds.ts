import type { PlainMessage } from "@/i18n/translate";

export const DOCUMENT_KINDS = [
  "invoice",
  "credit_note",
  "confirmation",
  "warranty",
  "manual",
  "return_label",
  "other",
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DOCUMENT_LABELS: Record<DocumentKind, PlainMessage> = {
  invoice: "Invoice or receipt",
  credit_note: "Credit note",
  confirmation: "Order confirmation",
  warranty: "Warranty",
  manual: "Manual",
  return_label: "Return label",
  other: "Other",
};

export const WARRANTY_KINDS = ["statutory", "manufacturer", "retailer", "custom"] as const;
export type WarrantyKind = (typeof WARRANTY_KINDS)[number];
/** These are legally different things and must never be merged into one "warranty" date. */
export const WARRANTY_LABELS: Record<WarrantyKind, { name: PlainMessage; help: PlainMessage }> = {
  statutory: {
    name: "Statutory rights",
    help: "Your legal rights against the seller (Gewährleistung). In the EU usually at least 2 years for new goods.",
  },
  manufacturer: {
    name: "Manufacturer guarantee",
    help: "A voluntary promise by the maker. Terms and length are set by the maker.",
  },
  retailer: {
    name: "Retailer guarantee",
    help: "A voluntary promise by the shop, for example an extended guarantee you bought.",
  },
  custom: { name: "Your own entry", help: "Any other date you want to remember." },
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_TYPES = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
} as const;
export type AcceptedType = keyof typeof ACCEPTED_TYPES;

/** Reads the real type from the first bytes. The name and the browser-supplied type are not trusted. */
export function detectFileType(bytes: Uint8Array): AcceptedType | null {
  const starts = (sig: number[], at = 0) => sig.every((b, i) => bytes[at + i] === b);
  if (starts([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}
