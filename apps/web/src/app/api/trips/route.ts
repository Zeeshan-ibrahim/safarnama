import { keepTrip, tripResponse } from "@/lib/trips-server";

/** Keeps a journey someone planned. Our API checks the values. */
export async function POST(request: Request) {
  return tripResponse(await keepTrip(await request.json().catch(() => null)));
}
