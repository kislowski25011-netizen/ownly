export const LANGUAGES = { de: "Deutsch", en: "English" } as const;
export type Language = keyof typeof LANGUAGES;

export const LANGUAGE_COOKIE = "ownly-language";
/** Set by the proxy for pages whose address decides the language, like /en. */
export const LANGUAGE_HEADER = "x-ownly-language";

export const isLanguage = (value: unknown): value is Language => value === "de" || value === "en";

/** Germany is the home market: no header means German, a header without German or English means English. */
export function preferredLanguage(acceptLanguage: string | null | undefined): Language {
  if (!acceptLanguage) return "de";
  const wanted = acceptLanguage
    .split(",")
    .map((part, index) => {
      const [tag = "", ...parameters] = part.trim().toLowerCase().split(";");
      const quality = parameters.find((p) => p.trim().startsWith("q="));
      return { tag: tag.split("-")[0], weight: quality ? Number(quality.trim().slice(2)) || 0 : 1, index };
    })
    .filter((entry) => entry.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  if (wanted.length === 0 || wanted[0]?.tag === "*") return "de";
  return wanted.map((entry) => entry.tag).find(isLanguage) ?? "en";
}

/** Pages for everyone exist at two addresses, so each language can be found and shared. German address, then English. */
const ADDRESSES = {
  "/": "/en",
  "/rueckgabefrist": "/en/return-deadline",
  "/privacy": "/en/privacy",
  "/impressum": "/en/legal-notice",
  "/kontakt": "/en/contact",
} as const;
export const PUBLIC_PAGES = Object.keys(ADDRESSES) as (keyof typeof ADDRESSES)[];
/** One page per shop, below the deadline check. The shop's part of the address is the same in both languages. */
export type PublicPage = keyof typeof ADDRESSES | `/rueckgabefrist/${string}`;
const SHOP_PAGE = /^(\/rueckgabefrist|\/en\/return-deadline)\/([a-z0-9-]+)$/;

export function localPath(path: PublicPage, language: Language): string {
  if (language === "de") return path;
  const shop = path.match(SHOP_PAGE)?.[2];
  return shop ? `${ADDRESSES["/rueckgabefrist"]}/${shop}` : ADDRESSES[path as keyof typeof ADDRESSES];
}
/** "/en/privacy" is the page "/privacy" in English. Null for every other address. */
export function readPublicPath(pathname: string): { path: PublicPage; language: Language } | null {
  for (const path of PUBLIC_PAGES)
    for (const language of ["de", "en"] as const) if (localPath(path, language) === pathname) return { path, language };
  const shop = pathname.match(SHOP_PAGE);
  return shop && { path: `/rueckgabefrist/${shop[2]}`, language: shop[1] === "/rueckgabefrist" ? "de" : "en" };
}
export const languageAlternates = (path: PublicPage, language: Language) => ({
  canonical: localPath(path, language),
  languages: { de: localPath(path, "de"), en: localPath(path, "en"), "x-default": localPath(path, "en") },
});

export const languageOf = (locale: string): Language => (locale.startsWith("de") ? "de" : "en");
