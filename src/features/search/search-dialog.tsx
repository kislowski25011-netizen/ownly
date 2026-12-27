"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import { CornerDownLeft, FileText, ListFilter, PackageOpen, Plus, Search, Upload, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as Radix } from "radix-ui";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { NAV, SETTINGS } from "@/components/layout/nav-items";
import { askToLogIn } from "@/lib/signed-out";
import { cn } from "@/lib/utils";
import { markWords } from "./match";
import type { SearchHit } from "./types";

/** What people call a page besides its name, in both languages. */
const OTHER_WORDS: Record<string, string> = {
  "/orders": "einkäufe käufe purchases",
  "/tracking": "paket pakete sendung versand parcel parcels shipping",
  "/returns": "rückgabe retoure erstattung geld zurück refund refunds money back",
  "/documents":
    "garantie gewährleistung rechnung rechnungen anleitung warranty warranties guarantee invoice receipt manual",
  "/spending": "budget geld ausgeben kategorien categories",
  "/assistant": "frage fragen hilfe assistent question help assistant",
  "/settings":
    "konto abmelden löschen herunterladen export sprache dunkel erinnerung account delete download language dark theme reminder",
};
type PageEntry = { href: string; title: PlainMessage; icon: LucideIcon };
const PAGES: PageEntry[] = [
  { href: "/orders/new", title: "Add order", icon: Plus },
  { href: "/documents?upload=1", title: "Upload document", icon: Upload },
  ...[...NAV, SETTINGS].map((n) => ({ href: n.href, title: n.label, icon: n.icon })),
];
const PAGE_ICONS = new Map(PAGES.map((p) => [p.href, p.icon]));
const ICONS = { order: PackageOpen, document: FileText, list: ListFilter, page: CornerDownLeft };
const GROUPS = { order: "Orders", document: "Documents", list: "Lists", page: "Go to" } as const;

const Marked = ({ text, query }: { text: string; query: string }) =>
  markWords(text, query).map((part, n) =>
    part.found ? (
      <mark key={n} className="bg-transparent font-semibold text-inherit">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );

/** Finds orders, documents and pages from anywhere. Opens with Cmd or Ctrl and K. */
export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        onOpenChange(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-50 animate-fade bg-overlay data-[state=closed]:animate-fade-out" />
        <Radix.Content
          aria-describedby={undefined}
          className="fixed inset-x-3 top-3 z-50 mx-auto max-w-xl animate-pop overflow-hidden rounded-xl bg-surface shadow-float data-[state=closed]:animate-pop-out sm:top-[14vh]"
        >
          <Radix.Title className="sr-only">{t("Search")}</Radix.Title>
          <SearchPanel close={() => onOpenChange(false)} />
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

type Found = { query: string; hits: SearchHit[]; failed?: boolean };

function SearchPanel({ close }: { close: () => void }) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found>({ query: "", hits: [] });
  const [active, setActive] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const query = text.trim();
  const searching = query.length >= 2 && found.query !== query;

  useEffect(() => {
    if (query.length < 2) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: abort.signal });
        if (response.status === 401) askToLogIn(() => setAttempt((n) => n + 1));
        if (!response.ok) throw new Error(String(response.status));
        setFound({ query, hits: (await response.json()) as SearchHit[] });
      } catch {
        if (!abort.signal.aborted) setFound({ query, hits: [], failed: true });
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, attempt]);

  const wanted = query.toLowerCase();
  const pages: SearchHit[] = PAGES.flatMap((p) => {
    const title = t(p.title);
    const other = (OTHER_WORDS[p.href] ?? "").split(" ");
    const fits = title.toLowerCase().includes(wanted) || (wanted.length > 2 && other.some((w) => w.startsWith(wanted)));
    return fits ? [{ kind: "page" as const, href: p.href, title }] : [];
  });
  // Earlier results stay while the next ones load, so the list does not flicker.
  const hits = [...(query.length < 2 ? [] : found.hits), ...pages];
  const current = Math.min(active, hits.length - 1);

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    close();
    router.push(hit.href);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (move && hits.length) {
      e.preventDefault();
      const next = (current + move + hits.length) % hits.length;
      setActive(next);
      list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Enter right after typing must not open a result of the previous search.
      if (!searching) go(hits[current]);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b px-4">
        <Search aria-hidden className="size-5 shrink-0 text-muted" />
        <input
          role="combobox"
          aria-label={t("Search orders, documents and pages")}
          aria-expanded={hits.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={hits.length ? `${id}-${current}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={t("Search product, shop or document")}
          maxLength={100}
          className="h-14 min-w-0 flex-1 bg-transparent text-[1rem] outline-none placeholder:text-muted"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
        <Radix.Close className="rounded-sm px-2 py-1 text-sm text-muted hover:text-ink">{t("Close")}</Radix.Close>
      </div>
      <p role="status" className="sr-only">
        {searching ? t("Searching") : query.length >= 2 ? t.count(found.hits.length, "1 result", "{n} results") : ""}
      </p>
      {!searching && query.length >= 2 && found.hits.length === 0 && (
        <p className="px-4 pt-4 text-sm text-muted">
          {found.failed
            ? t("The search did not answer. Check your connection.")
            : t("Nothing saved matches {query}.", { query: `"${query}"` })}
        </p>
      )}
      <ul
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label={t("Results")}
        className="max-h-[60dvh] overflow-y-auto p-2"
      >
        {hits.map((hit, n) => {
          const Icon = (hit.kind === "page" && PAGE_ICONS.get(hit.href)) || ICONS[hit.kind];
          return (
            <li key={`${hit.kind}${hit.href}`} role="presentation">
              {hits[n - 1]?.kind !== hit.kind && (
                <p aria-hidden className="px-3 pt-2 pb-1 text-xs text-muted">
                  {t(GROUPS[hit.kind])}
                </p>
              )}
              <div
                id={`${id}-${n}`}
                data-index={n}
                role="option"
                aria-selected={n === current}
                onPointerMove={() => setActive(n)}
                onClick={() => go(hit)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5",
                  n === current && "bg-sunken",
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">
                    <Marked text={hit.title} query={query} />
                  </span>
                  {hit.detail && (
                    <span className="block truncate text-sm text-muted">
                      <Marked text={hit.detail} query={query} />
                    </span>
                  )}
                  {hit.why && (
                    <span className="block truncate text-sm text-muted">
                      <Marked text={hit.why} query={query} />
                    </span>
                  )}
                </span>
                {n === current && <CornerDownLeft aria-hidden className="size-4 shrink-0 text-muted" />}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
