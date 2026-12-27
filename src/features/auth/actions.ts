"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { languageOf } from "@/i18n/config";
import { getLanguage, rememberLanguage } from "@/i18n/server";
import type { Message } from "@/i18n/translate";
import { done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { env } from "@/lib/env";
import { createClient, requireUser } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

const email = z.email("Enter a valid email address.").max(254);
const password = z.string().min(10, "Use at least 10 characters.").max(72, "Use at most 72 characters.");
export type AuthState = ActionResult<{ message: Message; email: string }> | null;

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password.") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return fail("Too many attempts. Wait a few minutes and try again.");
    if (error.code === "email_not_confirmed") return fail("Confirm your email first. The link is in your inbox.");
    if (error.code === "invalid_credentials") return fail("Email or password is not correct.");
    return fail("Sign-in is not available right now. Try again in a moment.");
  }
  // The account remembers its language, so it is right on a new device too.
  const { data: profile } = await supabase
    .from("profiles")
    .select("locale, onboarded_at")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.onboarded_at) await rememberLanguage(languageOf(profile.locale));
  revalidatePath("/", "layout");
  redirect(safeNextPath(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({ name: z.string().trim().max(80).optional(), email, password })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.name, language: await getLanguage() },
      emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
    },
  });
  if (error) {
    if (error.status === 429) return fail("Too many attempts. Wait a few minutes and try again.");
    if (error.code === "user_already_exists") return fail("This email already has an account. Log in instead.");
    if (error.code === "weak_password")
      return fail("That password is too easy to guess. Use a longer one.", {
        fields: { password: "That password is too easy to guess. Use a longer one." },
      });
    return fail("The account could not be created. Try again in a moment.");
  }
  // With email confirmation switched on there is no session yet.
  if (!data.session) return done({ message: "We sent a confirmation link to {email}.", email: parsed.data.email });
  revalidatePath("/", "layout");
  redirect("/welcome");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/update-password`,
  });
  // Same answer either way, so nobody can test which addresses have an account.
  return done({ message: "If {email} has an account, a reset link is on its way.", email: parsed.data.email });
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const { db } = await requireUser();
  const parsed = z.object({ password }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { error } = await db.auth.updateUser({ password: parsed.data.password });
  if (error)
    return fail(
      error.code === "same_password"
        ? "That is your current password. Choose a new one."
        : "The password could not be changed. Request a new link and try again.",
    );
  redirect("/overview");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
