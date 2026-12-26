import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-5 py-6">
      <Link href="/" className="self-start rounded-md">
        <Logo />
      </Link>
      <main className="my-auto py-10">{children}</main>
    </div>
  );
}
