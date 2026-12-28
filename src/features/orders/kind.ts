import { suggestCategory, type CategorySlug } from "./categories";

/** The signs that stand for a product without a photo. "other" is a parcel. */
export type ProductKind = CategorySlug | "shoes" | "furniture" | "kitchen";

const KINDS: ProductKind[] = [
  "fashion",
  "shoes",
  "electronics",
  "home",
  "furniture",
  "kitchen",
  "beauty",
  "groceries",
  "kids",
  "sports",
  "media",
  "hobby",
  "other",
];

const SHOES = /schuh|sneaker|stiefel|sandale|\bpumps?\b|\bshoes?\b|\bboots?\b|\bsandals?\b/i;
/** Things for shoes are no shoes. */
const FOR_SHOES =
  /schuh(regal|schrank|creme|spanner|anzieher|bürste|kipper)|handschuh|shoe (rack|cabinet|polish|care)/i;
/** The thing itself stands at the end of a German word: "Esstisch" is a table, "Tischlampe" is none. */
const FURNITURE =
  /(regal|schrank|tisch|stuhl|sessel|sofa|couch|bett|kommode|hocker)\b|\b(shelf|shelves|bookcase|wardrobe|desk|table|chair|armchair|stool|bed|dresser)\b(?! (lamp|linen|runner|cloth|cover))/i;
const KITCHEN =
  /(?<!blumen)topf|töpfe|pfanne|messer|geschirr|besteck|tasse|teller|mixer|pürier|wasserkocher|toaster|kaffee|küchen|\b(pots?|pans?|knife|knives|mugs?|plates?|cutlery|blender|kettle|coffee|kitchen)\b/i;
const isKind = (slug: string | null): slug is ProductKind => KINDS.some((k) => k === slug);

/** Which sign stands for a product without a photo. The category the person chose counts more than its name. */
export function productKind(name: string, categorySlug: string | null): ProductKind {
  const wearable = categorySlug === null || ["fashion", "sports", "kids"].includes(categorySlug);
  if (wearable && SHOES.test(name) && !FOR_SHOES.test(name)) return "shoes";
  const kind = isKind(categorySlug) ? categorySlug : (suggestCategory(name) ?? "other");
  if (kind !== "home") return kind;
  return FURNITURE.test(name) ? "furniture" : KITCHEN.test(name) ? "kitchen" : "home";
}
