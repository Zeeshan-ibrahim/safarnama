import { MAX_QUERY, searchPlaces } from "@/lib/places";
import { refuseSignedOut } from "@/lib/review-server";

/** Suggestions while someone types. The browser never talks to our API itself. */
export async function GET(request: Request) {
  const refused = await refuseSignedOut();
  if (refused) return refused;
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!query || query.length > MAX_QUERY) return Response.json([]);
  const result = await searchPlaces(query);
  return result.ok
    ? Response.json(result.data)
    : Response.json({ error: "unavailable" }, { status: 503 });
}
