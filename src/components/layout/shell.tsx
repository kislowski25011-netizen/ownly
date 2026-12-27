"use client";

import { useT } from "@/i18n/client";
import { ChevronsUpDown, Ellipsis, FilePlus, LogOut, Plus, Search, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Menu, MenuItem, MenuSeparator } from "@/components/ui/menu";
import { signOut } from "@/features/auth/actions";
import { forgetDrafts } from "@/features/orders/draft";
import { SearchDialog } from "@/features/search/search-dialog";
import { cn } from "@/lib/utils";
import { KeepFocus } from "./keep-focus";
import { Logo } from "./logo";
import { isActive, NAV, SETTINGS, type NavItem } from "./nav-items";

function SideLink({ item, active, children }: { item: NavItem; active: boolean; children?: ReactNode }) {
  const t = useT();
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors",
        active ? "font-medium text-ink" : "text-muted hover:bg-sunken hover:text-ink",
      )}
    >
      <item.icon aria-hidden className="size-[18px]" strokeWidth={1.8} />
      {t(item.label)}
      {children}
    </Link>
  );
}

function Tab({ item, active }: { item: NavItem; active: boolean }) {
  const t = useT();
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] min-[360px]:text-[0.75rem]",
        active ? "font-medium text-ink" : "text-muted",
      )}
    >
      <item.icon aria-hidden className="size-5" strokeWidth={1.8} />
      {t(item.label)}
    </Link>
  );
}

const rowStyle =
  "flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-sunken [&_svg]:size-5 [&_svg]:text-muted";

/** What was typed and not saved stays on this device, but not for the next person who uses it. */
function leave() {
  forgetDrafts();
  return signOut();
}

export function Shell({
  name,
  email,
  returnsWaiting,
  children,
}: {
  name: string | null;
  email: string;
  returnsWaiting?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const [add, setAdd] = useState(false);
  const [search, setSearch] = useState(false);
  const activeIndex = NAV.findIndex((n) => isActive(pathname, n.href));
  const tabs = [NAV[0], NAV[1], NAV[3]];
  const rest = [...NAV.filter((n) => !tabs.includes(n)), SETTINGS];

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t("Skip to content")}
      </a>

      <aside aria-label={t("Sidebar")} className="sticky top-0 hidden h-dvh flex-col border-r px-3 py-5 lg:flex">
        <Link href="/overview" className="mb-6 rounded-md px-3">
          <Logo />
        </Link>
        <Link href="/orders/new" className={cn(buttonStyles({ variant: "secondary" }), "mx-1 mb-5")}>
          <Plus aria-hidden />
          {t("Add order")}
        </Link>
        <button
          type="button"
          onClick={() => setSearch(true)}
          aria-keyshortcuts="Control+K Meta+K"
          className="mb-3 flex h-10 items-center gap-3 rounded-md px-3 text-sm text-muted transition-colors hover:bg-sunken hover:text-ink"
        >
          <Search aria-hidden className="size-[18px]" strokeWidth={1.8} />
          {t("Search")}
          <kbd aria-hidden className="ml-auto rounded-sm border px-1.5 font-sans text-xs">
            {t("Ctrl K")}
          </kbd>
        </button>
        <nav aria-label={t("Main")} className="relative grid gap-0.5">
          {/* One marker for all links: it slides to the page you open. Each row is 2.5rem plus the gap. */}
          <span
            aria-hidden
            className={cn(
              "absolute inset-x-0 top-0 h-10 rounded-md bg-surface shadow-lift transition-[translate,opacity] duration-300 ease-out",
              activeIndex < 0 && "opacity-0",
            )}
            style={{ translate: `0 calc(${Math.max(0, activeIndex)} * 2.625rem)` }}
          />
          {NAV.map((item) => (
            <SideLink key={item.href} item={item} active={isActive(pathname, item.href)}>
              {item.href === "/returns" && returnsWaiting}
            </SideLink>
          ))}
        </nav>
        <div className="mt-auto">
          <Menu
            align="start"
            side="top"
            trigger={
              <button
                type="button"
                className="flex h-12 w-full items-center gap-2 rounded-md px-3 text-left hover:bg-sunken"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{name || t("Your account")}</span>
                  <span className="block truncate text-xs text-muted">{email}</span>
                </span>
                <ChevronsUpDown aria-hidden className="size-4 text-muted" />
              </button>
            }
          >
            <MenuItem asChild>
              <Link href="/settings">
                <SETTINGS.icon />
                {t("Settings")}
              </Link>
            </MenuItem>
            <MenuSeparator />
            <MenuItem onSelect={() => void leave()}>
              <LogOut />
              {t("Log out")}
            </MenuItem>
          </Menu>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex h-14 items-center px-4 sm:px-6 lg:hidden">
          <Link href="/overview" className="flex rounded-md">
            <Logo />
          </Link>
          <Button
            variant="quiet"
            size="icon"
            aria-label={t("Search")}
            className="-mr-2 ml-auto"
            onClick={() => setSearch(true)}
          >
            <Search aria-hidden />
          </Button>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[70rem] px-4 pt-2 pb-28 outline-none sm:px-6 lg:px-10 lg:pt-10 lg:pb-16"
        >
          {children}
        </main>
      </div>

      <KeepFocus />
      <SearchDialog open={search} onOpenChange={setSearch} />

      <nav
        aria-label={t("Main")}
        className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-canvas px-1 pb-[env(safe-area-inset-bottom)] lg:hidden [@media(height<25rem)]:static"
      >
        {tabs.slice(0, 2).map((item) => (
          <Tab key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
        <div className="flex flex-1 items-center justify-center">
          <Dialog
            open={add}
            onOpenChange={setAdd}
            title={t("Add to OWNLY AI")}
            trigger={
              <Button size="icon" aria-label={t("Add")} className="size-11 rounded-full">
                <Plus className="!size-5" />
              </Button>
            }
          >
            {(close) => (
              <div className="-mx-2 grid">
                <Link href="/orders/new" onClick={close} className={rowStyle}>
                  <ShoppingBag aria-hidden />
                  <span>
                    {t("Order||noun")}
                    <span className="block text-sm text-muted">{t("Shop, product and price")}</span>
                  </span>
                </Link>
                <Link href="/documents?upload=1" onClick={close} className={rowStyle}>
                  <FilePlus aria-hidden />
                  <span>
                    {t("Invoice or document")}
                    <span className="block text-sm text-muted">{t("PDF or photo")}</span>
                  </span>
                </Link>
              </div>
            )}
          </Dialog>
        </div>
        <Tab item={tabs[2]} active={isActive(pathname, tabs[2].href)} />
        <Dialog
          open={more}
          onOpenChange={setMore}
          title={t("More")}
          trigger={
            <button
              type="button"
              className={cn(
                "flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.6875rem] min-[360px]:text-[0.75rem]",
                rest.some((r) => isActive(pathname, r.href)) ? "font-medium text-ink" : "text-muted",
              )}
            >
              <Ellipsis aria-hidden className="size-5" />
              {t("More")}
            </button>
          }
        >
          {(close) => (
            <div className="-mx-2 grid">
              {rest.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={rowStyle}
                >
                  <item.icon aria-hidden />
                  {t(item.label)}
                </Link>
              ))}
              <form action={signOut} onSubmit={forgetDrafts} className="mt-2 border-t pt-2">
                <button type="submit" className={rowStyle}>
                  <LogOut aria-hidden />
                  {t("Log out")}
                </button>
              </form>
            </div>
          )}
        </Dialog>
      </nav>
    </div>
  );
}
