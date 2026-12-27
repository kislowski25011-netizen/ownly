/**
 * The session ended while someone was filling in a form. Sending them to the login page would throw away what they typed,
 * so the page stays and asks for the password (features/auth/sign-in-again.tsx).
 */
const DIGEST = "SIGNED_OUT";
const EVENT = "ownly:signed-out";

/** Next.js hides messages of server errors from the browser. The digest is the part that gets through. */
export class SignedOutError extends Error {
  readonly digest = DIGEST;
  constructor() {
    super("signed out");
  }
}
export const isSignedOut = (cause: unknown) =>
  typeof cause === "object" && cause !== null && "digest" in cause && cause.digest === DIGEST;

/** Whose page this is. Someone else may log in on top of it and must not get what was typed here. */
let owner = "";
export const setPageOwner = (id: string) => void (owner = id);
export const pageOwner = () => owner;

/** Opens the login on top of the page. `retry` runs after it worked. */
export const askToLogIn = (retry?: () => void) =>
  window.dispatchEvent(new CustomEvent<{ retry?: () => void }>(EVENT, { detail: { retry } }));
export function onSignedOut(listener: (retry?: () => void) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<{ retry?: () => void }>).detail.retry);
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}
