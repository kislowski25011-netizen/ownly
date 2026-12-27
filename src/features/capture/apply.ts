import { suggestCategory } from "@/features/orders/categories";
import { emptyItem, type FormState } from "@/features/orders/form-state";
import type { Capture } from "./parse";

/** Fields of the form that a document can fill, each with the line the value came from. */
export type Sources = Partial<
  Record<
    "retailerName" | "orderNumber" | "orderedOn" | "total" | "currency" | "shipping" | "discount" | "items",
    string
  >
>;

/**
 * Puts what was found into the form. What a person typed stays, also when the document says something else: they had a
 * reason. Values from an earlier document are replaced, because they were never theirs.
 */
export function applyCapture(
  form: FormState,
  sources: Sources,
  capture: Capture,
  categories: { id: string; slug: string }[],
): { form: FormState; sources: Sources } {
  const next = { ...form };
  const from: Sources = { ...sources };
  const fill = <K extends Exclude<keyof Sources, "items">>(
    key: K,
    found: { value: FormState[K]; source: string } | null,
    empty: FormState[K],
  ) => {
    if (form[key] !== empty && !(key in sources)) return;
    next[key] = found ? found.value : empty;
    if (found) from[key] = found.source;
    else delete from[key];
  };
  fill("retailerName", capture.shop, "");
  fill("orderNumber", capture.orderNumber, "");
  fill("orderedOn", capture.orderedOn, "");
  fill("total", capture.total, null);
  fill("shipping", capture.shipping, null);
  fill("discount", capture.discount, null);
  // The currency always has a value, so it counts as typed only once an amount was typed.
  if (capture.currency && "total" in from)
    [next.currency, from.currency] = [capture.currency.value, capture.currency.source];

  const typed = form.items.some((i) => i.name.trim() || i.price !== null) && !("items" in sources);
  if (!typed && capture.items.length > 0) {
    next.items = capture.items.map(({ value }, n) => ({
      key: `found-${n}-${value.name}`,
      name: value.name,
      quantity: String(value.quantity),
      price: value.unitMinor,
      categoryId: categories.find((c) => c.slug === suggestCategory(value.name))?.id ?? "",
    }));
    from.items = capture.items.map((i) => i.source).join("\n");
  } else if ("items" in sources) {
    // Products of the document before this one.
    next.items = [emptyItem("first")];
    delete from.items;
  }
  return { form: next, sources: from };
}
