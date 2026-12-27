"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { languageOf } from "@/i18n/config";
import { getLanguage, rememberLanguage } from "@/i18n/server";
import type { Message } from "@/i18n/translate";
import { done, fail, invalid, type ActionResult } from "@/lib/action-result";
import { env } from "@/lib/env";
import { createClient, getUser, requireUser } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

const email = z.email("Enter a valid email address.").max(254);
const password = z.string().min(10, "Use at least 10 characters.").max(72, "Use at most 72 characters.");
export type AuthState = ActionResult<{ message: Message; email: string; otherPerson?: boolean }> | null;

/** When it worked, the session cookie is set. */
async function logIn(form: FormData): Promise<ActionResult<{ userId: string }>> {
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password.") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return fail("Too many attempts. Wait a few minutes and try again.");
    if (error.code === "email_not_confirmed")
      return fail("Confirm your email first. The link is in your inbox.", {
        values: { unconfirmed: parsed.data.email },
      });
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
  return done({ userId: data.user.id });
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const result = await logIn(form);
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  redirect(safeNextPath(form.get("next")));
}

/**
 * For the login on top of a page. The page stays, so nothing typed there is lost. When someone else logs in, the
 * browser has to leave the page: what was typed there belongs to the person it was made for.
 */
export async function signInAgain(_: AuthState, form: FormData): Promise<AuthState> {
  const result = await logIn(form);
  if (!result.ok) return result;
  const otherPerson = form.get("owner") !== result.data.userId;
  if (!otherPerson) revalidatePath("/", "layout");
  return done({ message: "You are logged in again.", email: "", otherPerson });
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
  const { email: address } = parsed.data;
  // Sent after the answer: a mail takes time, and that time would show which addresses have an account.
  after(async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(address, {
      redirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/update-password`,
    });
    if (error) console.error("reset mail not sent", { code: error.code });
  });
  return done({ message: "If {email} has an account, a reset link is on its way.", email: address });
}

/** Same answer for every address, for the same reason as above. */
export async function resendConfirmation(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z.object({ email }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { email: address } = parsed.data;
  after(async () => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: address,
      options: { emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/auth/confirm` },
    });
    if (error) console.error("confirmation mail not sent", { code: error.code });
  });
  return done({ message: "If {email} still has to be confirmed, a new link is on its way.", email: address });
}

const link = z.object({
  token: z.string().min(1).max(500),
  /** "code" comes from Supabase's own mail templates, everything else from ours. */
  type: z.enum(["code", "signup", "recovery", "email", "email_change", "invite", "magiclink"]),
});
export type LinkState = { expired: true } | { expired: false; error: Message } | null;

/** Runs when a person presses the button. Mail scanners only open the page, so they cannot use up the link. */
export async function openEmailLink(_: LinkState, form: FormData): Promise<LinkState> {
  const parsed = link.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { expired: true };
  const { token, type } = parsed.data;
  const supabase = await createClient();
  const { error } =
    type === "code"
      ? await supabase.auth.exchangeCodeForSession(token)
      : await supabase.auth.verifyOtp({ token_hash: token, type });
  if (error) {
    if (error.status === 429) return { expired: false, error: "Too many attempts. Wait a few minutes and try again." };
    if (!error.status || error.status >= 500)
      return { expired: false, error: "The link could not be checked right now. Try again in a moment." };
    return { expired: true };
  }
  revalidatePath("/", "layout");
  redirect(safeNextPath(form.get("next"), "/welcome"));
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  // This form has no login to fall back on: the link from the mail is the login.
  if (!(await getUser())) return fail("This link is no longer valid. Request a new one.");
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
  // Whoever knew the old password is out on every other device.
  await db.auth.signOut({ scope: "others" });
  redirect("/overview");
}

async function leave(scope: "local" | "global") {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope });
  revalidatePath("/", "layout");
  redirect("/login");
}
/** Only this device. The phone stays logged in when someone logs out on the laptop. */
export async function signOut() {
  await leave("local");
}
export async function signOutEverywhere() {
  await leave("global");
}
