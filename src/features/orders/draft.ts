import type { FormState } from "./form-state";

/** What was typed and not saved yet. It stays on this device and is never sent anywhere. */
export type Draft = {
  form: FormState;
  /** Fields that were read from a document, with the line they came from. */
  found: Record<string, string>;
  /** Stays the same for every try to save, so a repeated try cannot create a second order. */
  requestId: string;
  /** Files cannot be kept, only the name to choose it again. */
  fileName?: string;
};
type Stored = { version: 1; user: string; drafts: Record<string, Draft & { at: number }> };

const KEY = "ownly-order-draft";
const KEEP = 7 * 24 * 60 * 60 * 1000;

/** Which form a draft belongs to: a new order, an uploaded document, or one version of a saved order. */
export const draftPlace = (o: { id?: string; updatedAt?: string; documentId?: string; mailId?: string }) =>
  o.id
    ? `edit ${o.id} ${o.updatedAt}`
    : o.documentId
      ? `document ${o.documentId}`
      : o.mailId
        ? `mail ${o.mailId}`
        : "new";

function load(storage: Storage, user: string, now: number): Stored {
  const empty: Stored = { version: 1, user, drafts: {} };
  try {
    const stored = JSON.parse(storage.getItem(KEY) ?? "null") as Stored | null;
    // Someone else used this device before. What they typed is theirs, so it goes.
    if (!stored || stored.version !== 1 || stored.user !== user) {
      if (stored) storage.removeItem(KEY);
      return empty;
    }
    const drafts = Object.entries(stored.drafts).filter(([, d]) => now - d.at < KEEP);
    return { ...stored, drafts: Object.fromEntries(drafts) };
  } catch {
    return empty;
  }
}

/** Private windows and full devices refuse to store. The form works without it. */
function store(storage: Storage, value: Stored) {
  try {
    if (Object.keys(value.drafts).length) storage.setItem(KEY, JSON.stringify(value));
    else storage.removeItem(KEY);
  } catch {}
}

export function readDraft(storage: Storage, user: string, place: string, now = Date.now()): Draft | null {
  return load(storage, user, now).drafts[place] ?? null;
}
export function keepDraft(storage: Storage, user: string, place: string, draft: Draft, now = Date.now()) {
  const stored = load(storage, user, now);
  store(storage, { ...stored, drafts: { ...stored.drafts, [place]: { ...draft, at: now } } });
}
export function dropDraft(storage: Storage, user: string, place: string, now = Date.now()) {
  const stored = load(storage, user, now);
  store(storage, { ...stored, drafts: Object.fromEntries(Object.entries(stored.drafts).filter(([p]) => p !== place)) });
}
/** For logging out: nothing that was typed is left for the next person on this device. */
export function forgetDrafts() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
