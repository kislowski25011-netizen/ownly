import { titled } from "@/i18n/server";
import type { PlainMessage } from "@/i18n/translate";
import { LoginForm } from "@/features/auth/forms";

export const generateMetadata = titled("Log in");
const NOTICES: Record<string, PlainMessage> = {
  "account-deleted": "Your account is deleted, with all your records and files.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, notice } = await searchParams;
  return (
    <LoginForm
      next={typeof next === "string" ? next : undefined}
      notice={typeof notice === "string" ? NOTICES[notice] : undefined}
    />
  );
}
