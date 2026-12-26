import "server-only";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { LANGUAGE_COOKIE, LANGUAGE_HEADER, isLanguage, preferredLanguage, type Language } from "./config";
import { translator, type PlainMessage } from "./translate";

/** The address decides first (/en), then the saved choice, then the browser. */
export const getLanguage = cache(async (): Promise<Language> => {
  const [head, jar] = await Promise.all([headers(), cookies()]);
  const fromAddress = head.get(LANGUAGE_HEADER);
  if (isLanguage(fromAddress)) return fromAddress;
  const saved = jar.get(LANGUAGE_COOKIE)?.value;
  return isLanguage(saved) ? saved : preferredLanguage(head.get("accept-language"));
});

export const getT = async () => translator(await getLanguage());

export async function rememberLanguage(language: Language) {
  (await cookies()).set(LANGUAGE_COOKIE, language, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

export const titled = (title: PlainMessage) => async (): Promise<Metadata> => ({ title: (await getT())(title) });
