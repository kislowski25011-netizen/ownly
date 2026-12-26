import { titled } from "@/i18n/server";
import type { PlainMessage } from "@/i18n/translate";
import { LoginForm } from "@/features/auth/forms";

export const generateMetadata = titled("Log in");
const NOTICES: Record<string, PlainMessage> = {
  "link-expired": "This link has expired or was already used. Log in, or request a new one.",
  "account-deleted": "Your account and all its data were deleted.",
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
