// Accounts and roles. Types mirror apps/api/src/safarnama_api/review/schemas.py.

import type { SearchParams } from "./filters";

export type Role = "user" | "reviewer" | "admin" | "superadmin";
export type PersonStatus = "waiting" | "invited" | "active" | "blocked";

export interface Account {
  name: string;
  email: string;
  role: Role;
}

export interface Person extends Account {
  id: string;
  status: PersonStatus;
  answers: number;
  last_sign_in_at: string | null;
  created_at: string;
  is_you: boolean;
  can_change: boolean;
}

export const ROLES: Record<Role, { label: string; can: string }> = {
  user: { label: "User", can: "Has an account, but can't change any data" },
  reviewer: { label: "Reviewer", can: "Checks and corrects our travel data" },
  admin: {
    label: "Admin",
    can: "Everything a reviewer can, and looks after users and reviewers",
  },
  superadmin: {
    label: "Superadmin",
    can: "Everything an admin can, and decides who is an admin",
  },
};

export const isAdmin = (role: Role) =>
  role === "admin" || role === "superadmin";

/** The roles someone may give. Nobody can make a superadmin in the app. */
export const rolesToGive = (own: Role): Role[] =>
  own === "superadmin" ? ["user", "reviewer", "admin"] : ["user", "reviewer"];

export const isRole = (value: unknown): value is Role =>
  typeof value === "string" && value in ROLES;

/** Reviewers and admins work on our data, so they start there. */
export const homeOf = (role: Role) => (role === "user" ? "/" : "/review");

/** The page to return to after signing in. Null unless it is one of ours. */
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  try {
    // Browsers read "//x" and "/\\x" as another website, and so does URL.
    const url = new URL(value, "http://ours.invalid");
    return url.origin === "http://ours.invalid"
      ? url.pathname + url.search + url.hash
      : null;
  } catch {
    return null;
  }
}

/** Signs in first, then goes to this page. */
export function signInHref(path: string, params: SearchParams = {}): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const one of [value ?? []].flat()) query.append(name, one);
  }
  const next = query.size > 0 ? `${path}?${query}` : path;
  return `/sign-in?${new URLSearchParams({ next })}`;
}

export type TeamAction =
  "approve" | "decline" | "role" | "block" | "unblock" | "link";
export type TeamResult = { error: string } | { error: null; token?: string };

export const NO_ANSWER = "The server didn't respond. Please try again.";

const TEAM_ERRORS: Record<string, string> = {
  person_not_found: "This person is no longer in the list.",
  own_account: "You can't change your own account. Ask another admin.",
  superadmin_only: "Only the superadmin can do this.",
  not_waiting: "Someone already answered this request.",
  not_active: "This person can't get a link right now. Unblock them first.",
  waiting: "Approve this request first.",
  email_taken: "This email already has an account or a request.",
  not_valid: "Check the name and email address.",
  not_allowed: "Only admins can do this.",
  not_signed_in: "Your sign-in has ended. Sign in again.",
};

export const teamError = (code: string) => TEAM_ERRORS[code] ?? NO_ANSWER;

export interface FormState {
  attempt: number;
  error: string | null;
  field?: "name" | "email" | "password";
  done?: boolean;
  name: string;
  email: string;
}

export const EMPTY_FORM: FormState = {
  attempt: 0,
  error: null,
  name: "",
  email: "",
};

/** What went wrong with a sign-up, and beside which field to say it. */
export function signUpError(
  status: number,
  code: string | null,
): Pick<FormState, "error" | "field"> {
  if (code === "email_taken") {
    return {
      error: "This email already has an account or a request. Sign in instead.",
      field: "email",
    };
  }
  if (code === "not_valid") return { error: "Check your name and email." };
  if (status === 422) {
    return { error: "Use 12 to 128 characters.", field: "password" };
  }
  if (status === 429) {
    return {
      error: "Too many requests right now. Please try again in an hour.",
    };
  }
  return { error: NO_ANSWER };
}
