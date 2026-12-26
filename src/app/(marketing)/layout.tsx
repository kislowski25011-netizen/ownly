import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

const wrap = "mx-auto w-full max-w-[72rem] px-5 sm:px-8";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className={`${wrap} flex h-[4.5rem] items-center justify-between gap-4`}>
        <Link href="/" className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 text-sm">
          <Link href="/#how" className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            How it works
          </Link>
          <Link href="/#privacy" className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            Privacy
          </Link>
          <Link href="/#questions" className="hidden rounded-md px-3 py-2 text-muted hover:text-ink md:block">
            Questions
          </Link>
          <Link href="/login" className="rounded-md px-3 py-2 hover:bg-sunken">
            Log in
          </Link>
          <Button asChild size="sm" className="max-sm:hidden">
            <Link href="/signup">Create account</Link>
          </Button>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="border-t">
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-sm text-muted`}>
          <Logo className="text-base text-ink" />
          <nav aria-label="Footer" className="flex flex-wrap gap-5">
            <Link href="/privacy" className="hover:text-ink">
              Your data
            </Link>
            <Link href="/login" className="hover:text-ink">
              Log in
            </Link>
            <Link href="/signup" className="hover:text-ink">
              Create account
            </Link>
          </nav>
          <p>Early version. Not affiliated with any shop or carrier.</p>
        </div>
      </footer>
    </>
  );
}
