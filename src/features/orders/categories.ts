/** The shared categories in the database, by slug. */
export const CATEGORY_SLUGS = [
  "fashion",
  "electronics",
  "home",
  "beauty",
  "groceries",
  "kids",
  "sports",
  "media",
  "hobby",
  "other",
] as const;
export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

/**
 * Word stems in English and German. German joins words ("Regenjacke", "Ladekabel"), so stems of five letters or more
 * also match inside a word. Shorter ones, and those marked with "=", must be a word of their own.
 */
const STEMS: [CategorySlug, string][] = [
  ["kids", "baby kinder kids toddler windel diaper lego playmobil spielzeug toy toys schulranzen kinderwagen stroller"],
  [
    "sports",
    "running laufschuh yoga fitness hantel dumbbell fahrrad bicycle bike helm helmet zelt tent camping wander hiking fußball football ski tennis trikot jersey schlafsack rucksack backpack",
  ],
  [
    "electronics",
    "kopfhörer headphone earbuds airpods headset laptop notebook macbook tablet ipad iphone smartphone handy phone monitor fernseher tv kabel cable ladegerät charger powerbank kamera camera drucker printer tastatur keyboard maus mouse lautsprecher speaker konsole console playstation xbox nintendo router ssd festplatte usb smartwatch maschine machine staubsauger vacuum",
  ],
  [
    "beauty",
    "shampoo parfum perfume creme cream lotion serum mascara lippenstift lipstick makeup deo seife soap zahnpasta toothpaste zahnbürste toothbrush rasierer razor sonnenschutz sunscreen",
  ],
  [
    "groceries",
    "kaffee coffee tee tea schokolade chocolate wein wine bier beer müsli nudeln pasta gewürz spice olivenöl protein",
  ],
  [
    "media",
    "buch book books roman novel comic manga hörbuch audiobook vinyl schallplatte dvd blu-ray kalender calendar zeitschrift magazine",
  ],
  [
    "hobby",
    "bohrer drill schrauben screwdriver werkzeug tool tools farbe paint pinsel brush wolle yarn garten garden pflanze plant dünger holz gitarre guitar brettspiel puzzle",
  ],
  [
    "home",
    "lampe lamp regal shelf tisch =table stuhl chair sofa bett bed matratze mattress kissen pillow bettwäsche bedding decke blanket teppich rug vorhang curtain pfanne pan topf teller plate tasse mug besteck cutlery handtuch towel schrank wardrobe kommode spiegel mirror kerze candle vase",
  ],
  [
    "fashion",
    "shirt hemd bluse blouse hose trousers pants jeans hosen kleid dress rock skirt pullover sweater hoodie jacke jacket mantel coat schuh shoes sneaker stiefel boots socke socks unterwäsche underwear bra bikini mütze beanie schal scarf gürtel belt tasche bag handschuh gloves sonnenbrille sunglasses anzug suit blazer maxirock midirock minirock top tops tanktop shorts shorty leggings cardigan",
  ],
];

/** A first guess from the product name. The user sees it in the form and can change it. */
export function suggestCategory(name: string): CategorySlug | null {
  // "Cremefarben" is a colour, no cream, and "Goldfarben" no paint.
  const words = (name.toLowerCase().match(/[\p{L}-]+/gu) ?? []).filter((w) => !/\p{L}farben(e[mnrs]?)?$/u.test(w));
  if (words.length === 0) return null;
  for (const [slug, stems] of STEMS)
    for (const stem of stems.split(" "))
      if (words.some((w) => w === stem.replace("=", "") || (stem.length >= 5 && w.includes(stem)))) return slug;
  return null;
}
