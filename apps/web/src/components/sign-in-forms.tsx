"use client";

import { useActionState } from "react";
import type { SignInState } from "@/app/review/actions";

const FIELD =
  "mt-1 block w-full rounded-md border border-field bg-page px-3 py-2 font-normal";
const FORM = "border-line mt-6 max-w-md space-y-4 rounded-lg border p-5";
const LABEL = "block text-sm font-medium";

function Submit({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="bg-accent text-page rounded-md px-4 py-2 font-medium disabled:opacity-60"
    >
      {pending ? "Please wait…" : children}
    </button>
  );
}

function FormError({ message }: { message: string | null }) {
  return (
    message && (
      <p role="alert" className="font-medium">
        {message}
      </p>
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
