import { isTripId } from "@/lib/trips";
import { changeTrip, replaceTrip, tripResponse } from "@/lib/trips-server";

type Context = { params: Promise<{ id: string }> };

async function pass(
  request: Request,
  { params }: Context,
  send: typeof changeTrip,
) {
  const { id } = await params;
  if (!isTripId(id))
    return Response.json({ error: "invalid" }, { status: 400 });
  return tripResponse(await send(id, await request.json().catch(() => null)));
}

/** The journey was edited. */
export const PUT = (request: Request, context: Context) =>
  pass(request, context, replaceTrip);

/** Saves or renames it. */
export const PATCH = (request: Request, context: Context) =>
  pass(request, context, changeTrip);
