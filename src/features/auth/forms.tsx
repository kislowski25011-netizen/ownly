"use client";

import { useT } from "@/i18n/client";
import type { PlainMessage } from "@/i18n/translate";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { keepValues } from "@/components/ui/use-action";
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "./actions";

const link = "underline decoration-line underline-offset-4 hover:decoration-current";
const fieldError = (state: AuthState, name: string) => (state && !state.ok ? state.fields?.[name] : undefined);
const formError = (state: AuthState) => (state && !state.ok && !state.fields ? state.error : undefined);
const sent = (state: AuthState) => (state?.ok ? state.data : undefined);

function Sent({ message, email }: { message: string; email: string }) {
  const t = useT();
  return (
    <div role="status" className="grid gap-3">
      <h1 className="text-2xl">{t("Check your inbox")}</h1>
      <p className="text-muted">{t.known(message, { email })}</p>
      <p>
        <Link href="/login" className={link}>
          {t("Back to login")}
        </Link>
      </p>
    </div>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: PlainMessage }) {
  const t = useT();
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <h1 className="text-2xl">{t("Log in")}</h1>
      {notice && (
        <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm">
          {t(notice)}
        </p>
      )}
      <FormError>{formError(state)}</FormError>
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={t("Email")} error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Field label={t("Password")} error={fieldError(state, "password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}
      </Field>
      <Button type="submit" pending={pending}>
        {t("Log in")}
      </Button>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className={link}>
          {t("Forgot password?")}
        </Link>
        <Link href="/signup" className={link}>
          {t("Create account")}
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const t = useT();
  const [state, action, pending] = useActionState(signUp, null);
  const message = sent(state);
  if (message) return <Sent {...message} />;
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">{t("Create your account")}</h1>
        <p className="mt-1 text-muted">{t("No inbox access needed. You decide what goes in.")}</p>
      </div>
      <FormError>{formError(state)}</FormError>
      <Field label={t("First name")} optional error={fieldError(state, "name")}>
        {(p) => <Input {...p} name="name" autoComplete="given-name" maxLength={80} />}
      </Field>
      <Field label={t("Email")} error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Field label={t("Password")} hint={t("At least 10 characters")} error={fieldError(state, "password")}>
        {(p) => (
          <Input
            {...p}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            required
          />
        )}
      </Field>
      <Button type="submit" pending={pending}>
        {t("Create account")}
      </Button>
      <p className="text-sm text-muted">
        {t.rich("Read {link}.", {
          link: (
            <Link href="/privacy" className={link}>
              {t("how your data is handled")}
            </Link>
          ),
        })}{" "}
        {t("Already have an account?")}{" "}
        <Link href="/login" className={link}>
          {t("Log in")}
        </Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const t = useT();
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  const message = sent(state);
  if (message) return <Sent {...message} />;
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">{t("Reset your password")}</h1>
        <p className="mt-1 text-muted">{t("We send a link to your email address.")}</p>
      </div>
      <FormError>{formError(state)}</FormError>
      <Field label={t("Email")} error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Button type="submit" pending={pending}>
        {t("Send link")}
      </Button>
      <p className="text-sm">
        <Link href="/login" className={link}>
          {t("Back to login")}
        </Link>
      </p>
    </form>
  );
}

export function NewPasswordForm() {
  const t = useT();
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <h1 className="text-2xl">{t("Choose a new password")}</h1>
      <FormError>{formError(state)}</FormError>
      <Field label={t("New password")} hint={t("At least 10 characters")} error={fieldError(state, "password")}>
        {(p) => (
          <Input
            {...p}
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            maxLength={72}
            required
          />
        )}
      </Field>
      <Button type="submit" pending={pending}>
        {t("Save password")}
      </Button>
    </form>
  );
}
