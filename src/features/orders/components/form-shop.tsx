"use client";

import { useId, useState, type ReactNode } from "react";
import { Field, Input } from "@/components/ui/field";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { Shop } from "../estimate";

const MOST = 6;

/** The shop: one tap on a recent one, or a few letters and a row to pick. Any other name is fine as well. */
export function ShopField({
  value,
  shops,
  recent,
  onChange,
  error,
  hint,
}: {
  value: string;
  shops: Shop[];
  recent: string[];
  onChange: (name: string) => void;
  error?: string;
  hint?: ReactNode;
}) {
  const t = useT();
  const list = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wanted = value.trim().toLowerCase();
  const matches = wanted
    ? shops
        .filter((s) => s.name.toLowerCase().includes(wanted))
        .sort(
          (a, b) => Number(b.name.toLowerCase().startsWith(wanted)) - Number(a.name.toLowerCase().startsWith(wanted)),
        )
        .slice(0, MOST)
    : [];
  const shown = open && matches.length > 0 && !matches.some((s) => s.name.toLowerCase() === wanted);
  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
    setActive(-1);
  };

  return (
    <Field label={t("Shop")} error={error} hint={hint}>
      {(p) => (
        <>
          {recent.length > 0 && (
            <div role="group" aria-label={t("Your last shops")} className="mb-1 flex flex-wrap gap-2">
              {recent.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={wanted === name.toLowerCase()}
                  onClick={() => choose(name)}
                  className="h-11 max-w-full truncate rounded-md border border-control bg-surface px-3.5 text-sm transition-colors hover:border-ink/60 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas sm:h-10"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          <div className="relative">
            <Input
              {...p}
              role="combobox"
              aria-expanded={shown}
              aria-controls={list}
              aria-autocomplete="list"
              aria-activedescendant={shown && active >= 0 ? `${list}-${active}` : undefined}
              value={value}
              maxLength={80}
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
              className="h-11"
              onChange={(e) => {
                onChange(e.target.value);
                setOpen(true);
                setActive(-1);
              }}
              onBlur={() => setOpen(false)}
              onKeyDown={(e) => {
                if (!shown) return;
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const step = e.key === "ArrowDown" ? 1 : -1;
                  setActive((a) => (a + step + matches.length + (a < 0 && step < 0 ? 1 : 0)) % matches.length);
                } else if (e.key === "Enter" && active >= 0) {
                  e.preventDefault();
                  choose(matches[active]!.name);
                } else if (e.key === "Escape") setOpen(false);
              }}
            />
            <ul
              id={list}
              role="listbox"
              aria-label={t("Suggestions")}
              hidden={!shown}
              className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 animate-pop overflow-y-auto rounded-md border bg-surface p-1 shadow-float"
            >
              {shown &&
                matches.map((s, i) => (
                  <li
                    key={s.id}
                    id={`${list}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    // The field keeps the focus, so the list does not close before the tap counts.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(s.name)}
                    className={cn(
                      "flex h-11 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 hover:bg-sunken",
                      i === active && "bg-sunken",
                    )}
                  >
                    <span className="truncate">{s.name}</span>
                    {s.windowDays !== null && (
                      <span className="shrink-0 text-sm text-muted">{t("{n} days", { n: s.windowDays })}</span>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        </>
      )}
    </Field>
  );
}
