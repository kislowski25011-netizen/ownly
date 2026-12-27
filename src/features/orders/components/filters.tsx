"use client";

import { useT } from "@/i18n/client";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { ORDER_LABELS, ORDER_STATUSES } from "../status";

const EXTRA = ["category", "retailer", "from", "to", "sort"] as const;

/** Filters live in the address, so a filtered list can be bookmarked and the back button works. */
export function OrderFilterBar({
  retailers,
  categories,
}: {
  retailers: { id: string; name: string }[];
  categories: { id: string; name: string }[];
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(() => EXTRA.some((k) => params.get(k)));
  const [text, setText] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const update = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    next.delete("page");
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  const active = EXTRA.filter((k) => params.get(k)).length;
  const status = params.get("status") ?? "";

  return (
    <div className="mb-5 grid gap-3" aria-busy={pending}>
      <div className="flex gap-2">
        <div className="relative flex-1 sm:max-w-md">
          <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
          <Input
            type="search"
            aria-label={t("Search orders")}
            placeholder={t("Search shop, product or order number")}
            className="pl-9"
            value={text}
            onChange={(e) => {
              const q = e.target.value;
              setText(q);
              clearTimeout(timer.current);
              timer.current = setTimeout(() => update({ q: q.trim() }), 250);
            }}
          />
        </div>
        <Button variant="secondary" aria-expanded={open} aria-controls="order-filters" onClick={() => setOpen(!open)}>
          <SlidersHorizontal aria-hidden />
          <span className="max-sm:sr-only">{t("Filters")}</span>
          {active > 0 && (
            <span>
              {active}
              <span className="sr-only"> {t("active")}</span>
            </span>
          )}
        </Button>
      </div>
      <div role="group" aria-label={t("Status")} className="-mx-1 flex gap-1 overflow-x-auto px-1 py-1">
        {["", ...ORDER_STATUSES].map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={status === s}
            onClick={() => update({ status: s })}
            className={cn(
              "h-9 shrink-0 rounded-md px-3 text-sm transition-colors",
              status === s
                ? "bg-surface font-medium shadow-lift ring-1 ring-line"
                : "text-muted hover:bg-sunken hover:text-ink",
            )}
          >
            {s ? t(ORDER_LABELS[s as keyof typeof ORDER_LABELS]) : t("All")}
          </button>
        ))}
      </div>
      {open && (
        <div id="order-filters" className="grid animate-rise items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label={t("Shop")}>
            {(p) => (
              <Select
                {...p}
                value={params.get("retailer") ?? ""}
                onChange={(e) => update({ retailer: e.target.value })}
              >
                <option value="">{t("Any shop")}</option>
                {retailers.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Category")}>
            {(p) => (
              <Select
                {...p}
                value={params.get("category") ?? ""}
                onChange={(e) => update({ category: e.target.value })}
              >
                <option value="">{t("Any category")}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t("Ordered from")}>
            {(p) => (
              <Input
                {...p}
                type="date"
                value={params.get("from") ?? ""}
                onChange={(e) => update({ from: e.target.value })}
              />
            )}
          </Field>
          <Field label={t("Ordered until")}>
            {(p) => (
              <Input
                {...p}
                type="date"
                value={params.get("to") ?? ""}
                onChange={(e) => update({ to: e.target.value })}
              />
            )}
          </Field>
          <Field label={t("Sort")}>
            {(p) => (
              <Select {...p} value={params.get("sort") ?? ""} onChange={(e) => update({ sort: e.target.value })}>
                <option value="">{t("Newest first")}</option>
                <option value="oldest">{t("Oldest first")}</option>
                <option value="highest">{t("Highest price first")}</option>
              </Select>
            )}
          </Field>
        </div>
      )}
      {(active > 0 || status || params.get("q")) && (
        <div>
          <Button
            variant="quiet"
            size="sm"
            className="-ml-2"
            onClick={() => {
              setText("");
              start(() => router.replace(pathname, { scroll: false }));
            }}
          >
            <X aria-hidden />
            {t("Clear all filters")}
          </Button>
        </div>
      )}
    </div>
  );
}
