import { addStop, type JourneyRequest } from "@/lib/journey";
import { refuseSignedOut } from "@/lib/review-server";

/** What one more stop does to a journey, for the preview. Our API checks the values. */
export async function POST(request: Request) {
  const refused = await refuseSignedOut();
  if (refused) return refused;
  const body = (await request.json().catch(() => null)) as {
    journey?: JourneyRequest;
    ref?: unknown;
  } | null;
  if (!body?.journey || typeof body.ref !== "string") {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const result = await addStop(body.journey, body.ref);
  if (result.ok) return Response.json(result.data);
  const status = result.reason === "unavailable" ? 503 : 422;
  return Response.json({ error: result.reason }, { status });
}
