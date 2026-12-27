"use client";

import { useT } from "@/i18n/client";
import { pageOwner } from "@/lib/signed-out";
import type { PlainMessage } from "@/i18n/translate";
import Link from "next/link";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { keepValues } from "@/components/ui/use-action";
import {
  openEmailLink,
  requestPasswordReset,
  resendConfirmation,
  signIn,
  signInAgain,
  signUp,
  updatePassword,
  type AuthState,
} from "./actions";

const link = "underline decoration-line underline-offset-4 hover:decoration-current";
const fieldError = (state: AuthState, name: string) => (state && !state.ok ? state.fields?.[name] : undefined);
const plainError = (state: AuthState) => (state && !state.ok && !state.fields ? state.error : undefined);
const sent = (state: AuthState) => (state?.ok ? state.data : undefined);

function Problem({ state }: { state: AuthState }) {
  const t = useT();
  const error = plainError(state);
  return <FormError>{error && t.known(error)}</FormError>;
}

/** After a mistake the cursor goes to the first field that needs attention, which also reads the mistake out. */
function useFirstMistake(state: AuthState) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state && !state.ok && state.fields) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);
  return form;
}

/** A heading that replaces a form. Taking the focus announces it. */
function Outcome({ title }: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <h1 ref={heading} tabIndex={-1} className="text-2xl outline-none">
      {title}
    </h1>
  );
}

function Sent({ message, email, children }: { message: string; email: string; children?: ReactNode }) {
  const t = useT();
  return (
    <div className="grid gap-3">
      <Outcome title={t("Check your inbox")} />
      <p className="break-words text-muted">{t.known(message, { email })}</p>
      {children}
      <p>
        <Link href="/login" className={link}>
          {t("Back to login")}
        </Link>
      </p>
    </div>
  );
}

/** With a known address only a button, otherwise with a field. */
export function ResendForm({ email }: { email?: string }) {
  const t = useT();
  const [state, action, pending] = useActionState(resendConfirmation, null);
  const form = useFirstMistake(state);
  const answer = sent(state);
  if (answer)
    return (
      <p role="status" className="rounded-md bg-sunken px-3 py-2 text-sm break-words">
        {t.known(answer.message, { email: answer.email })}
      </p>
    );
  return (
    <form ref={form} action={action} onSubmit={keepValues(action)} noValidate className="grid gap-4">
      <Problem state={state} />
      {email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <Field label={t("Email")} error={fieldError(state, "email")}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
        </Field>
      )}
      <Button type="submit" variant={email ? "secondary" : "primary"} pending={pending}>
        {t("Send a new link")}
      </Button>
    </form>
  );
}

/** What a link in a mail opens. The link is only used when the button is pressed. */
export function EmailLinkForm(props: { token: string; type: string; next: string; reset: boolean }) {
  const { token, type, next, reset } = props;
  const t = useT();
  const [state, action, pending] = useActionState(openEmailLink, null);
  if (state?.expired) return <LinkExpired reset={reset} />;
  return (
    <form action={action} className="grid gap-5">
      <div>
        <h1 className="text-2xl">{reset ? t("Choose a new password") : t("Confirm your email address")}</h1>
        <p className="mt-1 text-muted">
          {reset ? t("Continue to choose your new password.") : t("One tap and your account is ready.")}
        </p>
      </div>
      <FormError>{state ? t.known(state.error) : undefined}</FormError>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={next} />
      <Button type="submit" pending={pending}>
        {reset ? t("Continue") : t("Confirm")}
      </Button>
    </form>
  );
}

export function LinkExpired({ reset }: { reset: boolean }) {
  const t = useT();
  return (
    <div className="grid gap-5">
      <div>
        <Outcome title={t("This link no longer works")} />
        <p className="mt-1 text-muted">{t("It has expired or was already used.")}</p>
      </div>
      {reset ? (
        <Button asChild>
          <Link href="/forgot-password">{t("Request a new link")}</Link>
        </Button>
      ) : (
        <ResendForm />
      )}
      <p className="text-sm">
        <Link href="/login" className={link}>
          {reset ? t("Back to login") : t("Already confirmed? Log in")}
        </Link>
      </p>
    </div>
  );
}

function LoginFields({ state, focus }: { state: AuthState; focus?: boolean }) {
  const t = useT();
  return (
    <>
      <Field label={t("Email")} error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" autoFocus={focus} required />}
      </Field>
      <Field label={t("Password")} error={fieldError(state, "password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}
      </Field>
    </>
  );
}

/** The login on top of a page whose session ended. */
export function LoginAgainForm({ onDone }: { onDone: () => void }) {
  const t = useT();
  const [state, action, pending] = useActionState(async (previous: AuthState, data: FormData) => {
    data.set("owner", pageOwner());
    const next = await signInAgain(previous, data);
    // A full load, so nothing of the other person stays in the browser's memory.
    if (next?.ok && next.data.otherPerson) window.location.replace("/overview");
    else if (next?.ok) onDone();
    return next;
  }, null);
  const form = useFirstMistake(state);
  return (
    <form ref={form} onSubmit={keepValues(action)} noValidate className="grid gap-4">
      <Problem state={state} />
      <LoginFields state={state} focus />
      <Button type="submit" pending={pending}>
        {t("Log in and continue")}
      </Button>
      <p className="text-sm">
        <Link href="/forgot-password" target="_blank" className={link}>
          {t("Forgot password?")}
        </Link>
      </p>
    </form>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: PlainMessage }) {
  const t = useT();
  const [state, action, pending] = useActionState(signIn, null);
  const form = useFirstMistake(state);
  const unconfirmed = state && !state.ok ? state.values?.unconfirmed : undefined;
  return (
    <div className="grid gap-5">
      <form ref={form} action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
        <h1 className="text-2xl">{t("Log in")}</h1>
        {notice && (
          <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm">
            {t(notice)}
          </p>
        )}
        <Problem state={state} />
        <input type="hidden" name="next" value={next ?? ""} />
        <LoginFields state={state} />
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
      {unconfirmed && <ResendForm key={unconfirmed} email={String(unconfirmed)} />}
    </div>
  );
}

export function SignupForm() {
  const t = useT();
  const [state, action, pending] = useActionState(signUp, null);
  const form = useFirstMistake(state);
  const message = sent(state);
  if (message)
    return (
      <Sent {...message}>
        <p className="text-sm text-muted">
          {t(
            "Nothing there after a few minutes? Look in your spam folder. If you already have an account, log in instead.",
          )}
        </p>
        <ResendForm email={message.email} />
      </Sent>
    );
  return (
    <form ref={form} action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">{t("Create your account")}</h1>
        <p className="mt-1 text-muted">{t("No inbox access needed. You decide what goes in.")}</p>
      </div>
      <Problem state={state} />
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
  const form = useFirstMistake(state);
  const message = sent(state);
  if (message) return <Sent {...message} />;
  return (
    <form ref={form} action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">{t("Reset your password")}</h1>
        <p className="mt-1 text-muted">{t("We send a link to your email address.")}</p>
      </div>
      <Problem state={state} />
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
  const form = useFirstMistake(state);
  return (
    <form ref={form} action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <h1 className="text-2xl">{t("Choose a new password")}</h1>
      <Problem state={state} />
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
      <p className="text-sm">
        <Link href="/forgot-password" className={link}>
          {t("Request a new link")}
        </Link>
      </p>
    </form>
  );
}
