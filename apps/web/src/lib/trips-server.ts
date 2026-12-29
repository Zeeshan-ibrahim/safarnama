// Server-only calls for the trips of whoever is signed in.

import { type ApiResult, request } from "./api";
import { sessionToken } from "./review-server";
import type { Trip } from "./trips";

async function call<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<ApiResult<T>> {
  const token = await sessionToken();
  if (!token)
    return { ok: false, reason: "unavailable", code: "not_signed_in" };
  return request<T>(`/trips${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined && { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const getTrips = () => call<Trip[]>("");
export const getTrip = (id: string) => call<Trip>(`/${id}`);
export const keepTrip = (body: unknown) => call<Trip>("", "POST", body);
export const replaceTrip = (id: string, body: unknown) =>
  call<Trip>(`/${id}`, "PUT", body);
export const changeTrip = (id: string, body: unknown) =>
  call<Trip>(`/${id}`, "PATCH", body);
export const copyTrip = (id: string) => call<Trip>(`/${id}/copy`, "POST");
export const removeTrip = (id: string) => call<void>(`/${id}`, "DELETE");

const STATUS: Record<string, number> = {
  not_signed_in: 401,
  trip_not_found: 404,
  too_many_trips: 409,
};

/** Passes an answer on to our own pages. */
export function tripResponse(result: ApiResult<Trip>): Response {
  if (result.ok) {
    const { id, saved, name } = result.data;
    return Response.json({ id, saved, name });
  }
  const status =
    STATUS[result.code] ?? (result.reason === "invalid_filter" ? 422 : 503);
  return Response.json({ error: result.code }, { status });
}
