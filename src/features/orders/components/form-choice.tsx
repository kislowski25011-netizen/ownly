"use client";

import { useId, type ReactNode } from "react";
import { useT } from "@/i18n/client";

/** One question with a few answers, each one tap. Nothing is chosen until the person chooses. */
export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string;
  hint?: ReactNode;
}) {
  const t = useT();
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <p id={`${id}-label`} className="text-sm font-medium">
        {label}
      </p>
      <div
        role="radiogroup"
        aria-labelledby={`${id}-label`}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        aria-invalid={error ? true : undefined}
        tabIndex={-1}
        className="flex flex-wrap gap-2 rounded-md outline-none"
      >
        {options.map((o) => (
          <label
            key={o.value}
            className="flex h-11 cursor-pointer items-center rounded-md border border-control bg-surface px-3.5 text-sm transition-colors hover:border-ink/60 in-aria-invalid:border-danger has-checked:border-ink has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent sm:h-10"
          >
            <input
              type="radio"
              name={id}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            {o.label}
          </label>
        ))}
      </div>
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
