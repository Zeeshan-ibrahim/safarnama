// Server-only calls to the account and review endpoints. The session token stays in an
// httpOnly cookie, so scripts in the browser can't read it.

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type ApiFailure, type ApiResult, get } from "./api";
import {
  type Account,
  NO_ANSWER,
  type Person,
  type Role,
  signInHref,
  signUpError,
  type TeamAction,
  teamError,
  type TeamResult,
} from "./account";
import type { Options, PlaceProfile } from "./changes";
import { pictureError, type TeamPicture } from "./pictures";
import { getApiBaseUrl } from "./config";
import type { SearchParams } from "./filters";
import {
  errorMessage,
  type FormValues,
  type ItemDetail,
  reviewBody,
  type ReviewItem,
} from "./review";

const COOKIE = "session";

/** Only for the header: the session may have ended. `getAccount` asks the API. */
export const hasSession = async () => (await cookies()).has(COOKIE);

async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(COOKIE)?.value;
}

async function getSignedIn<T>(path: string): Promise<ApiResult<T>> {
  return get<T>(`/review${path}`, await sessionToken());
}

/** Cached per request, because several parts of a page ask. */
export const getAccount = cache(async (): Promise<ApiResult<Account>> =>
  (await hasSession())
    ? getSignedIn<Account>("/me")
    : { ok: false, reason: "unavailable", code: "not_signed_in" },
);

/** Not cached, for right after signing in. */
export async function getRole(): Promise<Role | null> {
  const account = await getSignedIn<Account>("/me");
  return account.ok ? account.data.role : null;
}

/**
 * For pages that need an account of any role. Others are sent to sign in, and come back
 * afterwards. Returns a failure when we can't tell, so the page must stay closed.
 */
export async function requireAccount(
  path: string,
  params?: SearchParams,
): Promise<ApiFailure | null> {
  const account = await getAccount();
  if (account.ok) return null;
  if (account.code === "not_signed_in") redirect(signInHref(path, params));
  return account;
}

/** The same for requests from our own pages. Null when the person may go on. */
export async function refuseSignedOut(): Promise<Response | null> {
  const account = await getAccount();
  if (account.ok) return null;
  const signedOut = account.code === "not_signed_in";
  return Response.json(
    { error: signedOut ? "not_signed_in" : "unavailable" },
    { status: signedOut ? 401 : 503 },
  );
}
export const getTeam = () => getSignedIn<Person[]>("/team");
export const getReviewItems = () => getSignedIn<ReviewItem[]>("/items");
export const getReviewItem = (ref: string) =>
  getSignedIn<ItemDetail>(`/item?${new URLSearchParams({ ref })}`);
export const getReviewStops = (drive: string, kind: string) =>
  getSignedIn<ReviewItem[]>(`/stops?${new URLSearchParams({ drive, kind })}`);

export const getOptions = () => getSignedIn<Options>("/options");
export const getPlaceProfile = (ref: string) =>
  getSignedIn<PlaceProfile>(`/place?${new URLSearchParams({ ref })}`);

export const getPictures = (place: string) =>
  getSignedIn<TeamPicture[]>(`/pictures?${new URLSearchParams({ place })}`);

/** Adds, orders or removes a picture. Returns an error message, or null. */
export async function changePicture(
  method: "POST" | "DELETE",
  path: string,
  jpeg?: Blob,
): Promise<string | null> {
  try {
    const token = await sessionToken();
    const response = await fetch(`${getApiBaseUrl()}/review/pictures${path}`, {
      method,
      headers: {
        ...(jpeg && { "content-type": "image/jpeg" }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: jpeg && (await jpeg.arrayBuffer()),
      cache: "no-store",
      signal: AbortSignal.timeout(40_000), // the API passes the file on first
    });
    return response.ok ? null : pictureError(await codeOf(response));
  } catch {
    return NO_ANSWER;
  }
}

/** Leaves the page when someone may not see it, or isn't signed in. */
export function requireAccess(failure: ApiFailure): void {
  if (failure.code === "not_signed_in") redirect("/sign-in");
  if (failure.code === "not_allowed") redirect("/account");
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
  return (await postChange("/item", reviewBody(ref, form))).error;
}

/** Saves a place or drive. `ref` is set when it is a new one. */
export async function postChange(
  path: "/item" | "/places" | "/place" | "/place/visibility" | "/drives",
  body: unknown,
): Promise<{ error: string | null; ref?: string }> {
  try {
    const response = await post(path, body);
    if (response.status === 204) return { error: null };
    const answer: unknown = await response.json().catch(() => null);
    if (!response.ok) return { error: errorMessage(response.status, answer) };
    return { error: null, ref: (answer as { ref: string }).ref };
  } catch {
    return { error: NO_ANSWER };
  }
}

const SIGN_IN_ERRORS: Record<number, string> = {
  401: "The email or password is wrong. After 10 wrong tries, wait 15 minutes.",
  403: "Your account is waiting for approval. Try again once an admin has approved it.",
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
    path: "/",
  });
  return null;
}

async function codeOf(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  const detail =
    body && typeof body === "object" && "detail" in body ? body.detail : null;
  return typeof detail === "string" ? detail : "";
}

/** Asks for an account. An admin has to approve it. */
export async function requestAccount(body: {
  name: string;
  email: string;
  password: string;
}): Promise<ReturnType<typeof signUpError>> {
  try {
    const response = await post("/sign-up", body);
    if (response.ok) return { error: null };
    return signUpError(response.status, await codeOf(response));
  } catch {
    return { error: NO_ANSWER };
  }
}

async function changeTeam(path: string, body?: unknown): Promise<TeamResult> {
  try {
    const response = await post(`/team${path}`, body);
    if (!response.ok) return { error: teamError(await codeOf(response)) };
    if (response.status === 204) return { error: null };
    const { token } = (await response.json()) as { token: string };
    return { error: null, token };
  } catch {
    return { error: NO_ANSWER };
  }
}

export const changePerson = (id: string, action: TeamAction, role?: string) =>
  changeTeam(`/${encodeURIComponent(id)}/${action}`, role && { role });
export const invitePerson = (body: Record<string, string>) =>
  changeTeam("", body);

export async function endSession(): Promise<void> {
  try {
    await post("/sign-out");
  } catch {
    // Still forget the session in this browser. It expires on its own.
  }
  (await cookies()).delete(COOKIE);
}
