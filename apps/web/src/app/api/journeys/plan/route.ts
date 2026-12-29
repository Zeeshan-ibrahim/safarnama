import { type JourneyRequest, planJourney } from "@/lib/journey";
import { refuseSignedOut } from "@/lib/review-server";

/** Plans a journey for a page that isn't the journey itself. Our API checks the values. */
export async function POST(request: Request) {
  const refused = await refuseSignedOut();
  if (refused) return refused;
  const body = (await request.json().catch(() => null)) as {
    journey?: JourneyRequest;
  } | null;
  if (!body?.journey) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const result = await planJourney(body.journey);
  if (result.ok) return Response.json(result.data);
  const status = result.reason === "unavailable" ? 503 : 422;
  return Response.json({ error: result.reason }, { status });
}
