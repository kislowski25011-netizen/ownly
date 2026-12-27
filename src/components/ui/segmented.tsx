"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A few choices of which one is always on. The white tile slides to the chosen one. All parts are equally wide. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onValue,
  disabled,
}: {
  label: string;
  options: { value: Value; label: ReactNode; lang?: string }[];
  value: Value;
  onValue: (value: Value) => void;
  disabled?: boolean;
}) {
  const index = options.findIndex((o) => o.value === value);
  return (
    <div
      role="group"
      aria-label={label}
      className="relative inline-grid auto-cols-fr grid-flow-col rounded-[13px] bg-sunken p-1"
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-1 left-1 rounded-md bg-surface shadow-lift transition-transform duration-300 ease-out",
          index < 0 && "opacity-0",
        )}
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${Math.max(0, index) * 100}%)`,
        }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          lang={o.lang}
          disabled={disabled}
          aria-pressed={o.value === value}
          onClick={() => o.value !== value && onValue(o.value)}
          className={cn(
            "relative h-9 rounded-md px-4 text-sm transition-colors",
            o.value === value ? "font-medium" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
