"use client";

import { CircleAlert, CircleCheck, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import {
  type ComponentProps,
  type ReactNode,
  useActionState,
  useId,
  useState,
} from "react";
import { Message } from "@/components/notice";
import { EMPTY_FORM, type FormState } from "@/lib/account";

type Save = (previous: FormState, form: FormData) => Promise<FormState>;

function Field({
  label,
  hint,
  error,
  end,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string | null;
  end?: ReactNode;
} & ComponentProps<"input">) {
  const id = useId();
  const notes = [hint && `${id}-hint`, error && `${id}-error`];
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-muted text-sm">
          {hint}
        </p>
      )}
      <div className="relative mt-1.5">
        <input
          id={id}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={notes.filter(Boolean).join(" ") || undefined}
          className={`field ${end ? "pr-14" : ""} ${error ? "border-alert border-2" : ""}`}
          {...input}
        />
        {end}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-alert mt-1.5 flex items-start gap-2 text-sm"
        >
          <CircleAlert aria-hidden="true" className="size-5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}

function PasswordField(props: ComponentProps<typeof Field>) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <Field
      maxLength={128}
      {...props}
      type={shown ? "text" : "password"}
      end={
        <button
          type="button"
          aria-label="Show password"
          aria-pressed={shown}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-0.5 flex w-11 cursor-pointer items-center justify-center"
        >
          <Icon aria-hidden="true" className="size-5" />
        </button>
      }
    />
  );
}

const NEW_PASSWORD = {
  hint: "At least 12 characters",
  minLength: 12,
  autoComplete: "new-password",
};

function Submit({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-main min-h-12 w-full"
    >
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
  next,
}: {
  signIn: Save;
  next?: string | null; // the page that asked for the sign-in
}) {
  const [state, action, pending] = useActionState(signIn, EMPTY_FORM);
  return (
    <form action={action} className="mt-6 space-y-5">
      {next && <input type="hidden" name="next" value={next} />}
      <FormError message={state.error} />
      <Field
        // React clears the form after each attempt, so put the email back.
        key={state.attempt}
        label="Email"
        type="email"
        name="email"
        maxLength={254}
        autoComplete="username"
        placeholder="name@example.com"
        defaultValue={state.email}
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
      />
      <details className="text-sm">
        <summary className="link inline-block min-h-6 cursor-pointer">
          Forgot password?
        </summary>
        <p className="mt-2">
          Ask an admin for a new link. You can then choose a new password.
        </p>
      </details>
      <Submit pending={pending}>Sign in</Submit>
    </form>
  );
}

export function SignUpForm({ signUp }: { signUp: Save }) {
  const [state, action, pending] = useActionState(signUp, EMPTY_FORM);
  if (state.done) {
    return (
      <div role="status" className="mt-6">
        <CircleCheck aria-hidden="true" className="text-pine size-10" />
        <h2 className="text-heading mt-3">Your request was sent</h2>
        <p className="mt-2">
          An admin has to approve it before you can sign in. We don&apos;t send
          emails, so come back later and sign in with {state.email.trim()}.
        </p>
        <Link href="/" className="btn btn-main mt-5 min-h-12 w-full">
          Back to the home page
        </Link>
      </div>
    );
  }
  const beside = (field: FormState["field"]) =>
    state.field === field ? state.error : null;
  return (
    <form action={action} className="mt-6 space-y-5">
      <FormError message={state.field ? null : state.error} />
      <Field
        key={`name ${state.attempt}`}
        label="Name"
        name="name"
        maxLength={80}
        autoComplete="name"
        defaultValue={state.name}
      />
      <Field
        key={`email ${state.attempt}`}
        label="Email"
        type="email"
        name="email"
        maxLength={254}
        autoComplete="username"
        placeholder="name@example.com"
        defaultValue={state.email}
        error={beside("email")}
      />
      <PasswordField
        label="Password"
        name="password"
        error={beside("password")}
        {...NEW_PASSWORD}
      />
      <Submit pending={pending}>Create account</Submit>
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
  return (
    <form action={action} className="mt-6 max-w-md space-y-5">
      <FormError message={error} />
      <PasswordField label="New password" name="password" {...NEW_PASSWORD} />
      <PasswordField
        label="Repeat the password"
        name="repeat"
        autoComplete="new-password"
      />
      <Submit pending={pending}>Save and sign in</Submit>
    </form>
  );
}
