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

/** The start page and the privacy page exist at two addresses, so each language can be found and shared. */
export const PUBLIC_PAGES = ["/", "/privacy"] as const;
export type PublicPage = (typeof PUBLIC_PAGES)[number];
export const localPath = (path: PublicPage, language: Language) =>
  language === "de" ? path : path === "/" ? "/en" : `/en${path}`;
/** "/en/privacy" is the page "/privacy" in English. Null for every other address. */
export function readPublicPath(pathname: string): { path: PublicPage; language: Language } | null {
  for (const path of PUBLIC_PAGES)
    for (const language of ["de", "en"] as const) if (localPath(path, language) === pathname) return { path, language };
  return null;
}
export const languageAlternates = (path: PublicPage, language: Language) => ({
  canonical: localPath(path, language),
  languages: { de: localPath(path, "de"), en: localPath(path, "en"), "x-default": localPath(path, "en") },
});

export const languageOf = (locale: string): Language => (locale.startsWith("de") ? "de" : "en");
