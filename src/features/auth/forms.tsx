"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import { keepValues } from "@/components/ui/use-action";
import { requestPasswordReset, signIn, signUp, updatePassword, type AuthState } from "./actions";

const link = "underline decoration-line underline-offset-4 hover:decoration-current";
const fieldError = (state: AuthState, name: string) => (state && !state.ok ? state.fields?.[name] : undefined);
const formError = (state: AuthState) => (state && !state.ok && !state.fields ? state.error : undefined);
const sent = (state: AuthState) => (state?.ok ? state.data.message : undefined);

function Sent({ message }: { message: string }) {
  return (
    <div role="status" className="grid gap-3">
      <h1 className="text-2xl">Check your inbox</h1>
      <p className="text-muted">{message}</p>
      <p>
        <Link href="/login" className={link}>
          Back to login
        </Link>
      </p>
    </div>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = useActionState(signIn, null);
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <h1 className="text-2xl">Log in</h1>
      {notice && (
        <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm">
          {notice}
        </p>
      )}
      <FormError>{formError(state)}</FormError>
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Email" error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Field label="Password" error={fieldError(state, "password")}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}
      </Field>
      <Button type="submit" pending={pending}>
        Log in
      </Button>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className={link}>
          Forgot password?
        </Link>
        <Link href="/signup" className={link}>
          Create account
        </Link>
      </p>
    </form>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, null);
  const message = sent(state);
  if (message) return <Sent message={message} />;
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">Create your account</h1>
        <p className="mt-1 text-muted">No inbox access needed. You decide what goes in.</p>
      </div>
      <FormError>{formError(state)}</FormError>
      <Field label="First name" optional error={fieldError(state, "name")}>
        {(p) => <Input {...p} name="name" autoComplete="given-name" maxLength={80} />}
      </Field>
      <Field label="Email" error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Field label="Password" hint="At least 10 characters" error={fieldError(state, "password")}>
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
        Create account
      </Button>
      <p className="text-sm text-muted">
        Read{" "}
        <Link href="/privacy" className={link}>
          how your data is handled
        </Link>
        . Already registered?{" "}
        <Link href="/login" className={link}>
          Log in
        </Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, null);
  const message = sent(state);
  if (message) return <Sent message={message} />;
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <div>
        <h1 className="text-2xl">Reset your password</h1>
        <p className="mt-1 text-muted">We send a link to your email address.</p>
      </div>
      <FormError>{formError(state)}</FormError>
      <Field label="Email" error={fieldError(state, "email")}>
        {(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}
      </Field>
      <Button type="submit" pending={pending}>
        Send link
      </Button>
      <p className="text-sm">
        <Link href="/login" className={link}>
          Back to login
        </Link>
      </p>
    </form>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, null);
  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="grid gap-5">
      <h1 className="text-2xl">Choose a new password</h1>
      <FormError>{formError(state)}</FormError>
      <Field label="New password" hint="At least 10 characters" error={fieldError(state, "password")}>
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
        Save password
      </Button>
    </form>
  );
}
