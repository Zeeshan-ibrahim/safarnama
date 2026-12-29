// Server-only calls to the internal review endpoints. The session token stays in an
// httpOnly cookie, so scripts in the browser can't read it.

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { type ApiFailure, type ApiResult, get } from "./api";
import { getApiBaseUrl } from "./config";
import {
  errorMessage,
  type FormValues,
  type ItemDetail,
  reviewBody,
  type ReviewItem,
} from "./review";

const COOKIE = "review_session";
const NO_ANSWER = "The server didn't respond. Please try again.";

async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

async function getSignedIn<T>(path: string): Promise<ApiResult<T>> {
  return get<T>(`/review${path}`, await sessionToken());
}

export const getReviewer = () => getSignedIn<{ name: string }>("/me");
export const getReviewItems = () => getSignedIn<ReviewItem[]>("/items");
export const getReviewItem = (ref: string) =>
  getSignedIn<ItemDetail>(`/item?${new URLSearchParams({ ref })}`);
export const getReviewStops = (drive: string, kind: string) =>
  getSignedIn<ReviewItem[]>(`/stops?${new URLSearchParams({ drive, kind })}`);

/** Leaves the page when the reviewer isn't signed in or the review pages are off. */
export function requireAccess(failure: ApiFailure): void {
  if (failure.code === "review_disabled") notFound();
  if (failure.code === "not_signed_in") redirect("/review/sign-in");
}

async function post(path: string, body?: unknown): Promise<Response> {
  const token = await sessionToken();
  return fetch(`${getApiBaseUrl()}/review${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token && { authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
}

/** Returns an error message, or null when saved. */
export async function postReview(
  ref: string,
  form: FormValues,
): Promise<string | null> {
  try {
    const response = await post("/item", reviewBody(ref, form));
    if (response.ok) return null;
    return errorMessage(
      response.status,
      await response.json().catch(() => null),
    );
  } catch {
    return NO_ANSWER;
  }
}

const SIGN_IN_ERRORS: Record<number, string> = {
  401: "The email or password is wrong. After 10 wrong tries, wait 15 minutes.",
  404: "This link has expired or was already used. Ask for a new one.",
  422: "Use a password of 12 to 128 characters.",
};

/** Signs in and keeps the session. Returns an error message, or null. */
export async function startSession(
  how: "sign-in" | "set-password",
  body: Record<string, string>,
): Promise<string | null> {
  let session: { token: string; expires_in_seconds: number };
  try {
    const response = await post(`/${how}`, body);
    if (!response.ok) return SIGN_IN_ERRORS[response.status] ?? NO_ANSWER;
    session = await response.json();
  } catch {
    return NO_ANSWER;
  }
  (await cookies()).set(COOKIE, session.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: session.expires_in_seconds,
    path: "/review",
  });
  return null;
}

export async function endSession(): Promise<void> {
  try {
    await post("/sign-out");
  } catch {
    // Still forget the session in this browser. It expires on its own.
  }
  (await cookies()).delete({ name: COOKIE, path: "/review" });
}
