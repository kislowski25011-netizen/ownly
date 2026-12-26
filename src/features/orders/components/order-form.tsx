"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input, MoneyInput, Select, Textarea } from "@/components/ui/field";
import { Panel } from "@/components/ui/page";
import { useAction } from "@/components/ui/use-action";
import { CARRIERS, suggestCarrier, type CarrierId } from "@/features/tracking/carriers";
import { CURRENCIES, formatMoney, type Minor } from "@/lib/money";
import { saveOrder } from "../actions";
import { suggestCategory } from "../categories";
import { suggestedTotal } from "../total";
import { ORDER_LABELS, ORDER_STATUSES, type OrderStatus } from "../status";

type Item = { key: string; id?: string; name: string; quantity: string; price: Minor | null; categoryId: string };
export type OrderDraft = {
  id?: string;
  documentId?: string;
  retailerName: string;
  orderNumber: string;
  status: OrderStatus;
  orderedOn: string;
  deliveredOn: string;
  currency: string;
  shipping: Minor | null;
  discount: Minor | null;
  total: Minor | null;
  returnDeadline: string;
  notes: string;
  items: { id?: string; name: string; quantity: number; price: Minor | null; categoryId: string }[];
};

export function OrderForm({
  draft,
  retailers,
  categories,
  locale,
  today,
  documentTitle,
}: {
  draft: OrderDraft;
  retailers: string[];
  categories: { id: string; slug: string; name: string }[];
  locale: string;
  today: string;
  documentTitle?: string;
}) {
  const router = useRouter();
  const { run, pending, error, fields } = useAction();
  const counter = useRef(draft.items.length);
  const form = useRef<HTMLFormElement>(null);
  const [o, setO] = useState(draft);
  const [items, setItems] = useState<Item[]>(() =>
    draft.items.map((i, n) => ({ ...i, key: String(n), quantity: String(i.quantity) })),
  );
  const [tracking, setTracking] = useState<{ carrier: CarrierId; number: string }>({ carrier: "dhl", number: "" });
  // The total follows the products until someone types their own.
  const [ownTotal, setOwnTotal] = useState(draft.total !== null);
  const set = <K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) => setO((prev) => ({ ...prev, [key]: value }));
  const setItem = (key: string, change: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...change } : i)));

  const quantity = (i: Item) => Math.max(0, Math.trunc(Number(i.quantity)) || 0);
  const sum = suggestedTotal({
    items: items.map((i) => ({ quantity: quantity(i), unitPriceMinor: i.price ?? 0 })),
    shippingMinor: o.shipping ?? 0,
    discountMinor: o.discount ?? 0,
  });
  const total = ownTotal ? o.total : sum;
  const differs = ownTotal && total !== null && total !== sum && items.some((i) => i.price !== null);

  useEffect(() => {
    if (Object.keys(fields).length) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [fields]);

  const submit = () =>
    run(
      () =>
        saveOrder(
          {
            retailerName: o.retailerName,
            orderNumber: o.orderNumber,
            status: o.status,
            orderedOn: o.orderedOn,
            deliveredOn: o.status === "delivered" ? o.deliveredOn : "",
            currency: o.currency,
            shippingMinor: o.shipping ?? 0,
            discountMinor: o.discount ?? 0,
            totalMinor: total ?? -1,
            returnDeadline: o.returnDeadline,
            notes: o.notes,
            documentId: o.documentId,
            items: items.map((i) => ({
              id: i.id,
              name: i.name,
              quantity: quantity(i),
              unitPriceMinor: i.price ?? 0,
              categoryId: i.categoryId,
            })),
            tracking: tracking.number.trim() ? tracking : undefined,
          },
          o.id,
        ),
      {
        success: o.id ? "Changes saved" : "Order added",
        onSuccess: ({ id, warning }) => {
          if (warning) toast.warning(warning);
          router.push(`/orders/${id}`);
        },
      },
    );

  return (
    <form
      ref={form}
      noValidate
      className="grid gap-8"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {documentTitle && (
        <p className="rounded-md bg-accent-soft px-3.5 py-2.5 text-sm">
          Filled in from {documentTitle}. Compare it with the document before you save.
        </p>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-lg font-semibold">Order</legend>
        <Field label="Shop" error={fields.retailerName}>
          {(p) => (
            <>
              <Input
                {...p}
                list="shops"
                value={o.retailerName}
                onChange={(e) => set("retailerName", e.target.value)}
                maxLength={80}
                autoComplete="off"
                required
              />
              <datalist id="shops">
                {retailers.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Order number" optional error={fields.orderNumber}>
          {(p) => (
            <Input
              {...p}
              value={o.orderNumber}
              onChange={(e) => set("orderNumber", e.target.value)}
              maxLength={80}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Ordered on" error={fields.orderedOn}>
          {(p) => (
            <Input
              {...p}
              type="date"
              max={today}
              value={o.orderedOn}
              onChange={(e) => set("orderedOn", e.target.value)}
              required
            />
          )}
        </Field>
        <Field label="Status">
          {(p) => (
            <Select {...p} value={o.status} onChange={(e) => set("status", e.target.value as OrderStatus)}>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {ORDER_LABELS[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        {o.status === "delivered" && (
          <Field label="Delivered on" error={fields.deliveredOn} className="animate-rise">
            {(p) => (
              <Input
                {...p}
                type="date"
                max={today}
                min={o.orderedOn}
                value={o.deliveredOn}
                onChange={(e) => set("deliveredOn", e.target.value)}
              />
            )}
          </Field>
        )}
        <Field
          label="Return deadline"
          optional
          error={fields.returnDeadline}
          hint="Leave empty for an estimate. Enter the shop's date to be sure."
        >
          {(p) => (
            <Input
              {...p}
              type="date"
              min={o.orderedOn}
              value={o.returnDeadline}
              onChange={(e) => set("returnDeadline", e.target.value)}
            />
          )}
        </Field>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-lg font-semibold">Products</legend>
        {fields.items && <p className="mb-2 text-sm text-danger">{fields.items}</p>}
        <Panel>
          <ul className="divide-y">
            {items.map((item, n) => (
              <li
                key={item.key}
                className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-start gap-3 p-4 md:grid-cols-[minmax(0,1fr)_10rem_4.5rem_9rem_2.5rem]"
              >
                <Field label="Product" error={fields[`items.${n}.name`]} className="col-span-3 md:col-span-1">
                  {(p) => (
                    <Input
                      {...p}
                      value={item.name}
                      onChange={(e) => setItem(item.key, { name: e.target.value })}
                      onBlur={() => {
                        const slug = item.categoryId ? null : suggestCategory(item.name);
                        const found = categories.find((c) => c.slug === slug);
                        if (found) setItem(item.key, { categoryId: found.id });
                      }}
                      maxLength={200}
                      autoComplete="off"
                    />
                  )}
                </Field>
                <Field label="Category" className="col-span-3 md:col-span-1">
                  {(p) => (
                    <Select
                      {...p}
                      value={item.categoryId}
                      onChange={(e) => setItem(item.key, { categoryId: e.target.value })}
                    >
                      <option value="">None</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Field label="Qty" error={fields[`items.${n}.quantity`]}>
                  {(p) => (
                    <Input
                      {...p}
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(e) => setItem(item.key, { quantity: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                    />
                  )}
                </Field>
                <Field label="Price each" error={fields[`items.${n}.unitPriceMinor`]}>
                  {(p) => (
                    <MoneyInput
                      {...p}
                      key={o.currency}
                      value={item.price}
                      currency={o.currency}
                      locale={locale}
                      onValue={(price) => setItem(item.key, { price })}
                    />
                  )}
                </Field>
                <Button
                  variant="quiet"
                  size="icon"
                  aria-label={`Remove ${item.name || `product ${n + 1}`}`}
                  disabled={items.length === 1}
                  className="mt-[1.7rem]"
                  onClick={() => setItems((prev) => prev.filter((i) => i.key !== item.key))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        </Panel>
        <Button
          variant="quiet"
          size="sm"
          className="mt-2 -ml-1"
          disabled={items.length >= 100}
          onClick={() =>
            setItems((prev) => [
              ...prev,
              { key: String(counter.current++), name: "", quantity: "1", price: null, categoryId: "" },
            ])
          }
        >
          <Plus aria-hidden />
          Add product
        </Button>
      </fieldset>

      <fieldset className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <legend className="mb-3 text-lg font-semibold">Total</legend>
        <Field label="Shipping" optional>
          {(p) => (
            <MoneyInput
              {...p}
              key={o.currency}
              value={o.shipping}
              currency={o.currency}
              locale={locale}
              onValue={(v) => set("shipping", v)}
            />
          )}
        </Field>
        <Field label="Discount" optional>
          {(p) => (
            <MoneyInput
              {...p}
              key={o.currency}
              value={o.discount}
              currency={o.currency}
              locale={locale}
              onValue={(v) => set("discount", v)}
            />
          )}
        </Field>
        <Field
          label="You paid"
          error={fields.totalMinor}
          hint={
            differs ? (
              <>
                Products add up to {formatMoney(sum, o.currency, locale)}.{" "}
                <button type="button" className="underline underline-offset-2" onClick={() => setOwnTotal(false)}>
                  Use that
                </button>
              </>
            ) : undefined
          }
        >
          {(p) => (
            <MoneyInput
              {...p}
              key={o.currency}
              value={total}
              currency={o.currency}
              locale={locale}
              onValue={(v) => {
                set("total", v);
                setOwnTotal(true);
              }}
            />
          )}
        </Field>
        <Field label="Currency">
          {(p) => (
            <Select {...p} value={o.currency} onChange={(e) => set("currency", e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          )}
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-lg font-semibold">More</legend>
        {!o.id && o.status !== "cancelled" && (
          <>
            <Field label="Tracking number" optional error={fields["tracking.number"]}>
              {(p) => (
                <Input
                  {...p}
                  value={tracking.number}
                  maxLength={60}
                  autoComplete="off"
                  onChange={(e) => {
                    const number = e.target.value;
                    setTracking((t) => ({ number, carrier: suggestCarrier(number) ?? t.carrier }));
                  }}
                />
              )}
            </Field>
            <Field label="Carrier">
              {(p) => (
                <Select
                  {...p}
                  value={tracking.carrier}
                  onChange={(e) => setTracking((t) => ({ ...t, carrier: e.target.value as CarrierId }))}
                >
                  {Object.entries(CARRIERS).map(([id, c]) => (
                    <option key={id} value={id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        <Field label="Notes" optional error={fields.notes} className="sm:col-span-2">
          {(p) => <Textarea {...p} value={o.notes} onChange={(e) => set("notes", e.target.value)} maxLength={4000} />}
        </Field>
      </fieldset>

      <div className="grid gap-4 border-t pt-5">
        <FormError>{error}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" pending={pending}>
            {o.id ? "Save changes" : "Add order"}
          </Button>
          <Button asChild variant="quiet">
            <Link href={o.id ? `/orders/${o.id}` : "/orders"}>Cancel</Link>
          </Button>
        </div>
      </div>
    </form>
  );
}
