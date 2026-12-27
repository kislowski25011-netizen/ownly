import type { Metadata } from "next";
import { EmailLinkForm, LinkExpired } from "@/features/auth/forms";
import { getT } from "@/i18n/server";
import { safeNextPath } from "@/lib/utils";

export const generateMetadata = async (): Promise<Metadata> => ({
  title: (await getT())("Open the link from your email"),
  robots: { index: false },
});

const text = (value: string | string[] | undefined) => (typeof value === "string" && value ? value : null);

/** Opening the page changes nothing. Mail programs and scanners open links too, and that must not use them up. */
export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const params = await searchParams;
  const next = safeNextPath(params.next, "/welcome");
  const code = text(params.code);
  const token = code ?? text(params.token_hash);
  const type = code ? "code" : text(params.type);
  const reset = type === "recovery" || next === "/update-password";
  if (!token || !type) return <LinkExpired reset={reset} />;
  return <EmailLinkForm token={token} type={type} next={next} reset={reset} />;
}
