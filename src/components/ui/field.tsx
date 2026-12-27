"use client";

import { useT } from "@/i18n/client";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { formatMoney, looksLikeTwoAmounts, moneyInputValue, parseMoney, type Minor } from "@/lib/money";
import { cn } from "@/lib/utils";

/*
 * Text in fields stays at 16 px wherever a finger types: iPhones zoom into anything smaller, also in landscape.
 */
const control =
  "w-full rounded-md border border-control bg-surface px-3 text-ink transition-[border-color,box-shadow,background-color] duration-150 placeholder:text-muted hover:border-ink/60 focus-visible:border-accent focus-visible:shadow-[0_0_0_4px_var(--accent-soft)] focus-visible:outline-2 focus-visible:-outline-offset-1 aria-invalid:border-danger disabled:bg-sunken disabled:text-muted";

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
};

/** Label, hint and error around one control, wired up for screen readers. */
export function Field({ label, hint, error, optional, className, children }: FieldProps) {
  const t = useT();
  const id = useId();
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted"> {t("(optional)")}</span>}
      </label>
      {children({ id, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-danger">
          {t.known(error)}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(control, "h-10 text-[1rem] sm:pointer-fine:text-sm", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(control, "min-h-24 py-2 text-[1rem] sm:pointer-fine:text-sm", className)} {...props} />
);

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select className={cn(control, "h-10 appearance-none pr-9 text-[1rem] sm:pointer-fine:text-sm")} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-3 right-3 size-4 text-muted" />
    </span>
  );
}

type MoneyInputProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: Minor | null;
  currency: string;
  locale: string;
  onValue: (minor: Minor | null) => void;
};

/**
 * Accepts "1.299,95" and "1299.95". Reports integers in cents and shows what it understood on blur. Null means empty or
 * unreadable: a form asks `unreadableAmount` before it saves, so that a typing mistake never counts as "nothing".
 */
export function MoneyInput({ value, currency, locale, onValue, className, onBlur, ...props }: MoneyInputProps) {
  const t = useT();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const two = draft === null ? null : looksLikeTwoAmounts(draft, currency, locale);
  const read = (text: string) => (looksLikeTwoAmounts(text, currency, locale) ? null : parseMoney(text, currency));
  const invalid = draft !== null && draft.trim() !== "" && read(draft) === null;
  const described = [props["aria-describedby"], invalid && id].filter(Boolean).join(" ") || undefined;
  return (
    <span className="block">
      <span className="relative block">
        <input
          inputMode="decimal"
          autoComplete="off"
          className={cn(control, "h-10 pr-14 text-right text-[1rem] sm:pointer-fine:text-sm", className)}
          placeholder={moneyInputValue(0, currency, locale)}
          value={draft ?? (value === null ? "" : moneyInputValue(value, currency, locale))}
          onChange={(e) => {
            setDraft(e.target.value);
            onValue(e.target.value.trim() ? read(e.target.value) : null);
          }}
          onBlur={(e) => {
            if (!invalid) setDraft(null);
            onBlur?.(e);
          }}
          {...props}
          aria-invalid={invalid || props["aria-invalid"]}
          aria-describedby={described}
          data-unreadable={invalid || undefined}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted"
        >
          {currency}
        </span>
      </span>
      {invalid && (
        <span role="alert" id={id} className="mt-1 block text-xs text-danger">
          {two
            ? t("Do you mean {small} or {large}?", {
                small: formatMoney(two[0], currency, locale),
                large: formatMoney(two[1], currency, locale),
              })
            : t("Enter an amount like {example}.", { example: formatMoney(129995, currency, locale) })}
        </span>
      )}
    </span>
  );
}

/** The first amount in a form that could not be read, or null. */
export const unreadableAmount = (form: HTMLElement | null) =>
  form?.querySelector<HTMLElement>("[data-unreadable]") ?? null;

export const Checkbox = ({ className, ...props }: ComponentProps<"input">) => (
  <input type="checkbox" className={cn("check size-5 shrink-0 cursor-pointer", className)} {...props} />
);

export const FormError = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
      {children}
    </p>
  ) : null;
