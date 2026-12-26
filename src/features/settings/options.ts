import { CURRENCIES } from "@/lib/money";

/** Launch focus is Germany, then the rest of Europe. The country decides which return rules are assumed. */
export const COUNTRIES: {
  code: string;
  name: string;
  locale: string;
  currency: (typeof CURRENCIES)[number];
  timezone: string;
}[] = [
  { code: "DE", name: "Germany", locale: "de-DE", currency: "EUR", timezone: "Europe/Berlin" },
  { code: "AT", name: "Austria", locale: "de-AT", currency: "EUR", timezone: "Europe/Vienna" },
  { code: "BE", name: "Belgium", locale: "nl-BE", currency: "EUR", timezone: "Europe/Brussels" },
  { code: "CH", name: "Switzerland", locale: "de-CH", currency: "CHF", timezone: "Europe/Zurich" },
  { code: "CZ", name: "Czechia", locale: "cs-CZ", currency: "CZK", timezone: "Europe/Prague" },
  { code: "DK", name: "Denmark", locale: "da-DK", currency: "DKK", timezone: "Europe/Copenhagen" },
  { code: "ES", name: "Spain", locale: "es-ES", currency: "EUR", timezone: "Europe/Madrid" },
  { code: "FI", name: "Finland", locale: "fi-FI", currency: "EUR", timezone: "Europe/Helsinki" },
  { code: "FR", name: "France", locale: "fr-FR", currency: "EUR", timezone: "Europe/Paris" },
  { code: "GB", name: "United Kingdom", locale: "en-GB", currency: "GBP", timezone: "Europe/London" },
  { code: "GR", name: "Greece", locale: "el-GR", currency: "EUR", timezone: "Europe/Athens" },
  { code: "IE", name: "Ireland", locale: "en-IE", currency: "EUR", timezone: "Europe/Dublin" },
  { code: "IT", name: "Italy", locale: "it-IT", currency: "EUR", timezone: "Europe/Rome" },
  { code: "LU", name: "Luxembourg", locale: "fr-LU", currency: "EUR", timezone: "Europe/Luxembourg" },
  { code: "NL", name: "Netherlands", locale: "nl-NL", currency: "EUR", timezone: "Europe/Amsterdam" },
  { code: "NO", name: "Norway", locale: "nb-NO", currency: "NOK", timezone: "Europe/Oslo" },
  { code: "PL", name: "Poland", locale: "pl-PL", currency: "PLN", timezone: "Europe/Warsaw" },
  { code: "PT", name: "Portugal", locale: "pt-PT", currency: "EUR", timezone: "Europe/Lisbon" },
  { code: "SE", name: "Sweden", locale: "sv-SE", currency: "SEK", timezone: "Europe/Stockholm" },
  { code: "TR", name: "Türkiye", locale: "tr-TR", currency: "TRY", timezone: "Europe/Istanbul" },
  { code: "US", name: "United States", locale: "en-US", currency: "USD", timezone: "America/New_York" },
];
