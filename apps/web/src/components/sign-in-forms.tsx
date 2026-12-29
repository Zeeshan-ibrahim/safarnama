"use client";

import { useActionState } from "react";
import { Message } from "./notice";
import type { SignInState } from "@/app/review/actions";

const FIELD = "field mt-1.5";
const FORM = "border-line mt-6 max-w-md space-y-4 rounded-2xl border p-5";
const LABEL = "label";

function Submit({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button type="submit" disabled={pending} className="btn btn-main">
      {pending ? "Please wait…" : children}
    </button>
  );
}

function FormError({ message }: { message: string | null }) {
  return (
    message && (
      <div role="alert">
        <Message tone="alert">{message}</Message>
      </div>
    )
  );
}

export function SignInForm({
  signIn,
}: {
  signIn: (previous: SignInState, form: FormData) => Promise<SignInState>;
}) {
  const [state, action, pending] = useActionState(signIn, {
    error: null,
    email: "",
  });
  return (
    <form action={action} className={FORM}>
      <label className={LABEL}>
        Email
        <input
          key={state.email}
          type="email"
          name="email"
          required
          maxLength={254}
          autoComplete="username"
          defaultValue={state.email}
          className={FIELD}
        />
      </label>
      <label className={LABEL}>
        Password
        <input
          type="password"
          name="password"
          required
          maxLength={128}
          autoComplete="current-password"
          className={FIELD}
        />
      </label>
      <FormError message={state.error} />
      <Submit pending={pending}>Sign in</Submit>
    </form>
  );
}

export function SetPasswordForm({
  setPassword,
}: {
  setPassword: (
    previous: string | null,
    form: FormData,
  ) => Promise<string | null>;
}) {
  const [error, action, pending] = useActionState(
    (previous: string | null, form: FormData) => {
      // The code is after the # in the link, which browsers don't send by themselves.
      form.set("token", window.location.hash.slice(1));
      return setPassword(previous, form);
    },
    null,
  );
  const input = (name: string, label: string) => (
    <label className={LABEL}>
      {label}
      <input
        type="password"
        name={name}
        required
        minLength={12}
        maxLength={128}
        autoComplete="new-password"
        className={FIELD}
      />
    </label>
  );
  return (
    <form action={action} className={FORM}>
      {input("password", "New password (at least 12 characters)")}
      {input("repeat", "Repeat the password")}
      <FormError message={error} />
      <Submit pending={pending}>Save and sign in</Submit>
    </form>
  );
}
