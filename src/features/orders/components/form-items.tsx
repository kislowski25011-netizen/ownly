"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, MoneyInput, Select } from "@/components/ui/field";
import { useT } from "@/i18n/client";
import { suggestCategory } from "../categories";
import { emptyItem, type FormItem } from "../form-state";

const MOST = 100;
export type Category = { id: string; slug: string; name: string };
const newKey = () => crypto.randomUUID();

/** One line per product. Enter opens the next one, a pasted list becomes several. */
export function ItemLines({
  items,
  categories,
  onChange,
  fields,
  hint,
}: {
  items: FormItem[];
  categories: Category[];
  onChange: (items: FormItem[]) => void;
  fields: Record<string, string>;
  hint?: ReactNode;
}) {
  const t = useT();
  const id = useId();
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const next = useRef<string>(undefined);
  const categoryFor = (name: string) => categories.find((c) => c.slug === suggestCategory(name))?.id ?? "";

  const open = (after: number) => {
    const waiting = items[after + 1];
    if (waiting) return inputs.current.get(waiting.key)?.focus();
    if (items.length >= MOST) return;
    const added = emptyItem(newKey());
    next.current = added.key;
    onChange([...items, added]);
  };
  const remove = (n: number) => {
    // The focus moves first, otherwise it would fall to the start of the page.
    inputs.current.get((items[n + 1] ?? items[n - 1])!.key)?.focus();
    onChange(items.filter((_, i) => i !== n));
  };

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="grid gap-1.5">
      <p id={`${id}-label`} className="text-sm font-medium">
        {t("What is it?")} <span className="font-normal text-muted">{t("One product per line")}</span>
      </p>
      {fields.items && <p className="text-xs text-danger">{t.known(fields.items)}</p>}
      <ul className="grid gap-2">
        {items.map((item, n) => {
          const error = fields[`items.${n}.name`];
          return (
            <li key={item.key}>
              <div className="relative">
                <Input
                  ref={(el) => {
                    if (!el) return void inputs.current.delete(item.key);
                    inputs.current.set(item.key, el);
                    if (next.current === item.key) {
                      next.current = undefined;
                      el.focus();
                    }
                  }}
                  aria-label={n === 0 ? t("Product") : t("Product {n}", { n: n + 1 })}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${id}-${n}` : undefined}
                  value={item.name}
                  maxLength={200}
                  autoComplete="off"
                  enterKeyHint="next"
                  className={items.length > 1 ? "h-11 pr-11" : "h-11"}
                  onChange={(e) => onChange(items.map((i) => (i === item ? { ...i, name: e.target.value } : i)))}
                  onBlur={() => {
                    const category = item.categoryId ? "" : categoryFor(item.name);
                    if (category) onChange(items.map((i) => (i === item ? { ...i, categoryId: category } : i)));
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (item.name.trim()) open(n);
                  }}
                  onPaste={(e) => {
                    const lines = e.clipboardData
                      .getData("text")
                      .split(/[\r\n]+/)
                      .map((l) => l.trim().slice(0, 200))
                      .filter(Boolean);
                    if (lines.length < 2) return;
                    e.preventDefault();
                    const added = lines.map((name) => ({
                      ...emptyItem(newKey()),
                      name,
                      categoryId: categoryFor(name),
                    }));
                    const kept = item.name.trim() ? [...items.slice(0, n + 1)] : items.slice(0, n);
                    onChange([...kept, ...added, ...items.slice(n + 1)].slice(0, MOST));
                  }}
                />
                {items.length > 1 && (
                  <Button
                    variant="quiet"
                    size="icon"
                    aria-label={t("Remove {name}", { name: item.name || t("product {n}", { n: n + 1 }) })}
                    className="absolute top-0.5 right-0.5 text-muted"
                    onClick={() => remove(n)}
                  >
                    <X aria-hidden />
                  </Button>
                )}
              </div>
              {error && (
                <p id={`${id}-${n}`} className="mt-1 text-xs text-danger">
                  {t.known(error)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {hint}
      <Button
        variant="quiet"
        size="sm"
        className="-ml-3 justify-self-start"
        disabled={items.length >= MOST}
        onClick={() => {
          const free = items.findIndex((i) => !i.name.trim());
          if (free >= 0) inputs.current.get(items[free]!.key)?.focus();
          else open(items.length - 1);
        }}
      >
        <Plus aria-hidden />
        {t("Add product")}
      </Button>
    </div>
  );
}

/** Pieces, price and category of each product, for people who want to say more. */
export function ItemDetails({
  items,
  categories,
  onChange,
  fields,
  currency,
  locale,
}: {
  items: FormItem[];
  categories: Category[];
  onChange: (items: FormItem[]) => void;
  fields: Record<string, string>;
  currency: string;
  locale: string;
}) {
  const t = useT();
  const id = useId();
  const set = (item: FormItem, change: Partial<FormItem>) =>
    onChange(items.map((i) => (i === item ? { ...i, ...change } : i)));
  return (
    <div>
      <div className="divide-y rounded-md border">
        {items.map((item, n) => (
          <div
            key={item.key}
            role="group"
            aria-labelledby={`${id}-${n}`}
            className="grid grid-cols-[5rem_minmax(0,1fr)] gap-3 p-3.5 sm:grid-cols-[5rem_9rem_minmax(0,1fr)]"
          >
            <p id={`${id}-${n}`} className="col-span-full truncate text-sm">
              {item.name.trim() || t("Product {n}", { n: n + 1 })}
            </p>
            <Field label={t("Qty")} error={fields[`items.${n}.quantity`]}>
              {(p) => (
                <Input
                  {...p}
                  inputMode="numeric"
                  value={item.quantity}
                  onChange={(e) => set(item, { quantity: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                />
              )}
            </Field>
            <Field label={t("Price each")} error={fields[`items.${n}.unitPriceMinor`]}>
              {(p) => (
                <MoneyInput
                  {...p}
                  key={currency}
                  value={item.price}
                  currency={currency}
                  locale={locale}
                  onValue={(price) => set(item, { price })}
                />
              )}
            </Field>
            <Field label={t("Category")} className="max-sm:col-span-full">
              {(p) => (
                <Select {...p} value={item.categoryId} onChange={(e) => set(item, { categoryId: e.target.value })}>
                  <option value="">{t("None")}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted">{t("A price can stay empty. The amount you paid is what counts.")}</p>
    </div>
  );
}
