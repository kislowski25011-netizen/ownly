"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { Field, Input, MoneyInput, Select, Textarea } from "@/components/ui/field";
import type { Sources } from "@/features/capture/apply";
import { CARRIERS, suggestCarrier } from "@/features/tracking/carriers";
import { useT } from "@/i18n/client";
import { CURRENCIES } from "@/lib/money";
import type { FormState } from "../form-state";
import { ItemDetails, type Category } from "./form-items";

/** Fields that live behind "Add more". A problem or a found value in one of them opens it. */
const INSIDE =
  /^(orderNumber|orderedOn|returnDeadline|shippingMinor|discountMinor|currency|notes|tracking|items\.\d+\.(quantity|unitPriceMinor))/;
export const isInside = (fields: Record<string, string>) => Object.keys(fields).some((f) => INSIDE.test(f));

export function MoreFields({
  form,
  set,
  fields,
  categories,
  locale,
  today,
  open,
  onToggle,
  askOrderDate,
  withParcel,
  note,
}: {
  form: FormState;
  set: (change: Partial<FormState>) => void;
  fields: Record<string, string>;
  categories: Category[];
  locale: string;
  today: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  /** The order date stands here unless it is needed and asked further up. */
  askOrderDate: boolean;
  withParcel: boolean;
  note: (key: keyof Sources) => ReactNode;
}) {
  const t = useT();
  const { tracking } = form;
  return (
    <details open={open} onToggle={(e) => onToggle(e.currentTarget.open)} className="group border-y">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-md py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{t("Add more")}</span>
          <span className="block text-xs text-muted group-open:hidden">
            {t("Order date, order number, prices, shipping, parcel, notes")}
          </span>
        </span>
        <ChevronDown aria-hidden className="size-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-5 pt-2 pb-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {askOrderDate && (
            <OrderDate form={form} set={set} error={fields.orderedOn} today={today} hint={note("orderedOn")} optional />
          )}
          <Field label={t("Order number")} optional error={fields.orderNumber} hint={note("orderNumber")}>
            {(p) => (
              <Input
                {...p}
                value={form.orderNumber}
                onChange={(e) => set({ orderNumber: e.target.value })}
                maxLength={80}
                autoComplete="off"
              />
            )}
          </Field>
          <Field
            label={t("Return deadline")}
            optional
            error={fields.returnDeadline}
            hint={t("Leave empty for an estimate. Enter the shop's date to be sure.")}
          >
            {(p) => (
              <Input
                {...p}
                type="date"
                value={form.returnDeadline}
                onChange={(e) => set({ returnDeadline: e.target.value })}
              />
            )}
          </Field>
        </div>
        <ItemDetails
          items={form.items}
          categories={categories}
          fields={fields}
          currency={form.currency}
          locale={locale}
          onChange={(items) => set({ items })}
        />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {(["shipping", "discount"] as const).map((key) => (
            <Field
              key={key}
              label={key === "shipping" ? t("Shipping") : t("Discount")}
              optional
              error={fields[`${key}Minor`]}
              hint={note(key)}
            >
              {(p) => (
                <MoneyInput
                  {...p}
                  key={form.currency}
                  value={form[key]}
                  currency={form.currency}
                  locale={locale}
                  onValue={(value) => set({ [key]: value })}
                />
              )}
            </Field>
          ))}
          <Field label={t("Currency")} hint={note("currency")}>
            {(p) => (
              <Select {...p} value={form.currency} onChange={(e) => set({ currency: e.target.value })}>
                {[...new Set([...CURRENCIES, form.currency])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {withParcel && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("Tracking number")} optional error={fields["tracking.number"]}>
              {(p) => (
                <Input
                  {...p}
                  value={tracking.number}
                  maxLength={60}
                  autoComplete="off"
                  onChange={(e) =>
                    set({
                      tracking: {
                        number: e.target.value,
                        carrier: suggestCarrier(e.target.value) ?? tracking.carrier,
                      },
                    })
                  }
                />
              )}
            </Field>
            <Field label={t("Carrier")}>
              {(p) => (
                <Select
                  {...p}
                  value={tracking.carrier}
                  onChange={(e) => set({ tracking: { ...tracking, carrier: e.target.value } })}
                >
                  <option value="">{t("Not given")}</option>
                  {Object.entries(CARRIERS).map(([id, c]) => (
                    <option key={id} value={id}>
                      {t.known(c.name)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
        <Field label={t("Notes")} optional error={fields.notes}>
          {(p) => (
            <Textarea {...p} value={form.notes} onChange={(e) => set({ notes: e.target.value })} maxLength={4000} />
          )}
        </Field>
      </div>
    </details>
  );
}

export function OrderDate({
  form,
  set,
  error,
  today,
  hint,
  optional,
  label,
}: {
  form: FormState;
  set: (change: Partial<FormState>) => void;
  error?: string;
  today: string;
  hint?: ReactNode;
  optional?: boolean;
  label?: string;
}) {
  const t = useT();
  return (
    <Field label={label ?? t("Ordered on")} optional={optional} error={error} hint={hint}>
      {(p) => (
        <Input
          {...p}
          type="date"
          min="2000-01-01"
          max={today}
          value={form.orderedOn}
          onChange={(e) => set({ orderedOn: e.target.value })}
        />
      )}
    </Field>
  );
}
