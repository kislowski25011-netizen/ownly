"use client";

import { useT } from "@/i18n/client";
import { Plus, Search, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { ORDER_LABELS, ORDER_STATUSES } from "../status";

const EXTRA = ["category", "retailer", "from", "to", "sort"] as const;

/**
 * While someone types the year, the browser already reports 0002, 0020 and 0202. The field keeps what is typed, and the
 * list only hears about years that can be meant.
 */
function DateFilter({ value, onValue, ...props }: { value: string; onValue: (date: string) => void; id: string }) {
  const [typed, setTyped] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setTyped(value);
  }
  return (
    <Input
      {...props}
      type="date"
      value={typed}
      onChange={(e) => {
        const date = e.target.value;
        setTyped(date);
        if (date === "" || date >= "2000") onValue(date);
      }}
    />
  );
}

/** Filters live in the address, so a filtered list can be bookmarked and the back button works. */
export function OrderFilterBar({
  retailers,
  categories,
  children,
}: {
  retailers: { id: string; name: string }[];
  categories: { id: string; name: string }[];
  /** Stands at the end of the line with the status. */
  children?: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(() => EXTRA.some((k) => k !== "sort" && params.get(k)));
  const [text, setText] = useState(params.get("q") ?? "");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const box = useRef<HTMLInputElement>(null);
  // What was asked for last. The address follows a moment later, and a second choice must not undo the first.
  const wanted = useRef(new URLSearchParams(params));
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (pending) return;
    wanted.current = new URLSearchParams(params);
    // The menu entry "Orders" clears the filters, so the box must not keep the old word.
    if (document.activeElement !== box.current) setText(params.get("q") ?? "");
  }, [params, pending]);

  const go = () => {
    const next = wanted.current;
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  const update = (changes: Record<string, string>) => {
    const next = wanted.current;
    const before = next.toString();
    for (const [key, value] of Object.entries(changes))
      if (value) next.set(key, value);
      else next.delete(key);
    next.delete("page");
    if (next.toString() !== before) go();
  };
  const active = EXTRA.filter((k) => k !== "sort" && params.get(k)).length;
  const status = params.get("status") ?? "";

  const sorts = (
    <>
      <option value="">{t("Newest first")}</option>
      <option value="oldest">{t("Oldest first")}</option>
      <option value="highest">{t("Highest price first")}</option>
      <option value="lowest">{t("Lowest price first")}</option>
    </>
  );

  return (
    <div className="mb-5 grid gap-3" aria-busy={pending}>
      <div className="flex gap-2">
        <div className="relative flex-1 sm:max-w-md">
          <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
          <Input
            ref={box}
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
        <Select
          aria-label={t("Sort")}
          className="w-auto max-md:hidden"
          value={params.get("sort") ?? ""}
          onChange={(e) => update({ sort: e.target.value })}
        >
          {sorts}
        </Select>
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
        {/* From the lg breakpoint up the button in the sidebar does this. */}
        <Button asChild size="icon" className="lg:hidden">
          <Link href="/orders/new" aria-label={t("Add order")}>
            <Plus aria-hidden />
          </Link>
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 md:border-b">
        <div
          role="group"
          aria-label={t("Status")}
          className="flex [scrollbar-width:none] gap-5 overflow-x-auto max-md:w-full max-md:border-b max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:px-4"
        >
          {["", ...ORDER_STATUSES].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              onClick={() => update({ status: s })}
              className={cn(
                "h-10 min-w-6 shrink-0 border-b-2 text-sm transition-colors focus-visible:-outline-offset-2",
                status === s ? "border-ink font-medium" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {s ? t(ORDER_LABELS[s as keyof typeof ORDER_LABELS]) : t("All")}
            </button>
          ))}
        </div>
        {children}
      </div>
      {open && (
        <div id="order-filters" className="grid animate-rise items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            {(p) => <DateFilter {...p} value={params.get("from") ?? ""} onValue={(date) => update({ from: date })} />}
          </Field>
          <Field label={t("Ordered until")}>
            {(p) => <DateFilter {...p} value={params.get("to") ?? ""} onValue={(date) => update({ to: date })} />}
          </Field>
          <div className="md:hidden">
            <Field label={t("Sort")}>
              {(p) => (
                <Select {...p} value={params.get("sort") ?? ""} onChange={(e) => update({ sort: e.target.value })}>
                  {sorts}
                </Select>
              )}
            </Field>
          </div>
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
              clearTimeout(timer.current);
              // How the list looks is no filter.
              const view = wanted.current.get("view");
              wanted.current = new URLSearchParams(view ? { view } : {});
              go();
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
