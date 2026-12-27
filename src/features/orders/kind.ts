import type { PlainMessage } from "@/i18n/translate";
import { suggestCategory, type CategorySlug } from "./categories";

/** The white models in public/objects. "other" is a closed parcel. */
export type ProductKind = CategorySlug | "shoes" | "furniture" | "kitchen";

/** What a screen reader hears instead of the model. It must not sound like a photo of the product. */
export const MODEL_LABELS: Record<ProductKind, PlainMessage> = {
  fashion: "No photo yet. A white model of a shirt stands here.",
  shoes: "No photo yet. A white model of a boot stands here.",
  electronics: "No photo yet. A white model of a plug stands here.",
  home: "No photo yet. A white model of a lamp stands here.",
  furniture: "No photo yet. A white model of a chair stands here.",
  kitchen: "No photo yet. A white model of a cooking pot stands here.",
  beauty: "No photo yet. A white model of a bottle stands here.",
  groceries: "No photo yet. A white model of an apple stands here.",
  kids: "No photo yet. A white model of a stacking toy stands here.",
  sports: "No photo yet. A white model of a dumbbell stands here.",
  media: "No photo yet. A white model of a book stands here.",
  hobby: "No photo yet. A white model of a puzzle piece stands here.",
  other: "No photo yet. A white model of a parcel stands here.",
};

const SHOES = /schuh|sneaker|stiefel|sandale|\bpumps?\b|\bshoes?\b|\bboots?\b|\bsandals?\b/i;
/** Things for shoes are no shoes. */
const FOR_SHOES =
  /schuh(regal|schrank|creme|spanner|anzieher|bürste|kipper)|handschuh|shoe (rack|cabinet|polish|care)/i;
/** The thing itself stands at the end of a German word: "Esstisch" is a table, "Tischlampe" is none. */
const FURNITURE =
  /(regal|schrank|tisch|stuhl|sessel|sofa|couch|bett|kommode|hocker)\b|\b(shelf|shelves|bookcase|wardrobe|desk|table|chair|armchair|stool|bed|dresser)\b(?! (lamp|linen|runner|cloth|cover))/i;
const KITCHEN =
  /(?<!blumen)topf|töpfe|pfanne|messer|geschirr|besteck|tasse|teller|mixer|pürier|wasserkocher|toaster|kaffee|küchen|\b(pots?|pans?|knife|knives|mugs?|plates?|cutlery|blender|kettle|coffee|kitchen)\b/i;
const isKind = (slug: string | null): slug is ProductKind => slug !== null && slug in MODEL_LABELS;

/** Which model stands for a product without a photo. The category the person chose counts more than its name. */
export function productKind(name: string, categorySlug: string | null): ProductKind {
  const wearable = categorySlug === null || ["fashion", "sports", "kids"].includes(categorySlug);
  if (wearable && SHOES.test(name) && !FOR_SHOES.test(name)) return "shoes";
  const kind = isKind(categorySlug) ? categorySlug : (suggestCategory(name) ?? "other");
  if (kind !== "home") return kind;
  return FURNITURE.test(name) ? "furniture" : KITCHEN.test(name) ? "kitchen" : "home";
}
