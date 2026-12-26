"use client";

import { useT } from "@/i18n/client";
import { ChevronDown } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { formatMoney, moneyInputValue, parseMoney, type Minor } from "@/lib/money";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-control/70 bg-surface px-3 text-ink transition-colors placeholder:text-muted hover:border-control focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-0 aria-invalid:border-danger disabled:bg-sunken disabled:text-muted";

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
  <input className={cn(control, "h-10 text-[1rem] sm:text-sm", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(control, "min-h-24 py-2 text-[1rem] sm:text-sm", className)} {...props} />
);

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select className={cn(control, "h-10 appearance-none pr-9 text-[1rem] sm:text-sm")} {...props}>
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

/** Accepts "1.299,95" and "1299.95". Reports integers in cents and shows what it understood on blur. */
export function MoneyInput({ value, currency, locale, onValue, className, onBlur, ...props }: MoneyInputProps) {
  const t = useT();
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && draft.trim() !== "" && parseMoney(draft, currency) === null;
  return (
    <span className="relative block">
      <input
        inputMode="decimal"
        autoComplete="off"
        className={cn(control, "h-10 pr-14 text-right text-[1rem] sm:text-sm", className)}
        placeholder={moneyInputValue(0, currency, locale)}
        value={draft ?? (value === null ? "" : moneyInputValue(value, currency, locale))}
        onChange={(e) => {
          setDraft(e.target.value);
          onValue(e.target.value.trim() ? parseMoney(e.target.value, currency) : null);
        }}
        onBlur={(e) => {
          if (!invalid) setDraft(null);
          onBlur?.(e);
        }}
        {...props}
        aria-invalid={invalid || props["aria-invalid"]}
      />
      <span aria-hidden className="pointer-events-none absolute top-2.5 right-3 text-sm text-muted">
        {currency}
      </span>
      {invalid && (
        <span role="alert" className="mt-1 block text-xs text-danger">
          {t("Enter an amount like {example}.", { example: formatMoney(129995, currency, locale) })}
        </span>
      )}
    </span>
  );
}

export const Checkbox = ({ className, ...props }: ComponentProps<"input">) => (
  <input type="checkbox" className={cn("size-5 shrink-0 cursor-pointer accent-(--accent)", className)} {...props} />
);

export const FormError = ({ children }: { children?: ReactNode }) =>
  children ? (
    <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">
      {children}
    </p>
  ) : null;
