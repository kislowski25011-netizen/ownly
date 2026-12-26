import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-lg content-center justify-items-start gap-3 px-6">
      <Logo className="mb-6" />
      <h1 className="text-2xl">Page not found</h1>
      <p className="text-muted">The address may be mistyped, or the page has moved.</p>
      <Button asChild>
        <Link href="/">Go to the start page</Link>
      </Button>
    </main>
  );
}
