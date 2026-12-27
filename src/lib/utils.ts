import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Only addresses of this site may follow a login. Browsers drop tabs and line breaks, so "/\t/evil.example" is a foreign one. */
export function safeNextPath(value: unknown, fallback = "/overview") {
  // eslint-disable-next-line no-control-regex -- control characters are exactly what has to be refused
  if (typeof value !== "string" || !value.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  const base = "http://internal.invalid";
  if (!URL.canParse(value, base)) return fallback;
  const url = new URL(value, base);
  return url.origin === base && !url.pathname.startsWith("//") ? value : fallback;
}
