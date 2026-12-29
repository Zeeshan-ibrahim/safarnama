import { nearestPlace } from "@/lib/places";
import { refuseSignedOut } from "@/lib/review-server";

/** The town nearest to someone who chose "Use my location". Nothing is stored. */
export async function POST(request: Request) {
  const refused = await refuseSignedOut();
  if (refused) return refused;
  const body = (await request.json().catch(() => null)) as {
    lat?: unknown;
    lon?: unknown;
  } | null;
  if (typeof body?.lat !== "number" || typeof body.lon !== "number") {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const result = await nearestPlace({ lat: body.lat, lon: body.lon });
  if (result.ok) return Response.json(result.data);
  const status = result.reason === "not_found" ? 404 : 503;
  return Response.json({ error: result.reason }, { status });
}
