import { LANGUAGES } from "@/i18n/config";
import { getLanguage } from "@/i18n/server";

/** A plain link, not a page change inside the app: the whole page has to come back in the other language. */
export async function LanguageLink() {
  const other = (await getLanguage()) === "de" ? "en" : "de";
  return (
    <a href={`/language?to=${other}`} lang={other} hrefLang={other} rel="nofollow" className="hover:text-ink">
      {LANGUAGES[other]}
    </a>
  );
}
