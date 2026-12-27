/**
 * The first part of every address that needs an account. The proxy sends visitors from here to the login.
 * tests/unit/site.test.ts compares it with the folders, so a new area cannot be forgotten.
 */
export const PRIVATE_AREAS = [
  "api",
  "assistant",
  "documents",
  "orders",
  "overview",
  "returns",
  "settings",
  "spending",
  "tracking",
  "update-password",
  "welcome",
];
export const needsLogin = (pathname: string) => PRIVATE_AREAS.includes(pathname.split("/")[1] ?? "");
