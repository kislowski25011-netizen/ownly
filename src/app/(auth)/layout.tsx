import Link from "next/link";
import { LanguageLink } from "@/components/layout/language-link";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-5 py-6">
      <header>
        <Link href="/" className="inline-flex rounded-md">
          <Logo />
        </Link>
      </header>
      <main className="my-auto py-10">{children}</main>
      <footer className="text-sm text-muted">
        <LanguageLink />
      </footer>
    </div>
  );
}
