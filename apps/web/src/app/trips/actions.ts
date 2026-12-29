"use server";

import { revalidatePath } from "next/cache";
import type { ApiResult } from "@/lib/api";
import { isTripId, tripError } from "@/lib/trips";
import { changeTrip, copyTrip, removeTrip } from "@/lib/trips-server";

/** Returns an error message, or null when it is done. */
async function run(
  id: string,
  action: (id: string) => Promise<ApiResult<unknown>>,
): Promise<string | null> {
  const result = isTripId(id)
    ? await action(id)
    : ({ ok: false, code: "trip_not_found" } as const);
  revalidatePath("/trips");
  return result.ok ? null : tripError(result.code);
}

export const saveTrip = async (id: string) =>
  run(id, (trip) => changeTrip(trip, { saved: true }));

export const renameTrip = async (id: string, name: string) =>
  run(id, (trip) => changeTrip(trip, { name: name.trim() || null }));

export const duplicateTrip = async (id: string) => run(id, copyTrip);

export const deleteTrip = async (id: string) => run(id, removeTrip);
