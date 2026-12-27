import type { PlainMessage, Translate } from "@/i18n/translate";

export const wordsOf = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);

/** Words for a kind of file. People type "Rechnung", while the file is called "scan_0231.pdf". */
const KIND_WORDS = {
  invoice: /^(rechnung(en)?|quittung(en)?|beleg(e)?|kassenbon|invoices?|receipts?)$/,
  warranty: /^(garantie(schein|karte)?|gewährleistung|warranty|warranties|guarantee)$/,
  manual: /^(anleitung(en)?|bedienungsanleitung|handbuch|manuals?|instructions)$/,
  return_label: /^(retourenschein|rücksendeetikett|retourenlabel|label)$/,
} as const;

/** The kind a query asks for and the words that are left. Null when it names none. */
export function readKind(query: string) {
  const words = wordsOf(query);
  for (const [kind, pattern] of Object.entries(KIND_WORDS)) {
    const rest = words.filter((word) => !pattern.test(word));
    if (rest.length < words.length) return { kind: kind as keyof typeof KIND_WORDS, query: rest.join(" ") };
  }
  return null;
}

export const readYear = (query: string) => wordsOf(query).find((word) => /^20\d\d$/.test(word)) ?? null;

const LONGEST = 70;
/** The part of a longer text around the word, so a note does not fill the list. */
export function excerpt(text: string, word: string) {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= LONGEST) return flat;
  const at = Math.max(0, flat.toLowerCase().indexOf(word) - 24);
  const start = at === 0 ? 0 : flat.indexOf(" ", at) + 1;
  const end = Math.min(flat.length, start + LONGEST);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end).trim()}${end < flat.length ? "…" : ""}`;
}

type Place = { label: PlainMessage; text: string | null | undefined };
/** Says where a word was found when the line itself does not show it. Null when everything is visible already. */
export function whyFound(query: string, shown: string[], hidden: Place[], t: Translate): string | null {
  const visible = shown.join(" ").toLowerCase();
  for (const word of wordsOf(query)) {
    if (visible.includes(word)) continue;
    const place = hidden.find((p) => p.text?.toLowerCase().includes(word));
    if (place?.text) return t("{place}: {text}", { place: t(place.label), text: excerpt(place.text, word) });
  }
  return null;
}

/** Splits a text into pieces, so the found words can be set apart. */
export function markWords(text: string, query: string) {
  const words = wordsOf(query)
    .filter((word) => word.length > 1)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (words.length === 0) return [{ text, found: false }];
  return text
    .split(new RegExp(`(${words.join("|")})`, "gi"))
    .flatMap((part, index) => (part ? [{ text: part, found: index % 2 === 1 }] : []));
}
