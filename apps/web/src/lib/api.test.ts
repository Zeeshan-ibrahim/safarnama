import { afterEach, vi } from "vitest";
import { getDestination, getRegions, searchDestinations } from "./api";

function respond(body: unknown, status = 200) {
  const mock = vi.fn<typeof fetch>(async () =>
    typeof body === "string"
      ? new Response(body, { status })
      : Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe("discovery API client", () => {
  it("returns data and passes the query through", async () => {
    const mock = respond({ items: [], total: 0 });
    const result = await searchDestinations(new URLSearchParams("month=7"));
    expect(result).toEqual({ ok: true, data: { items: [], total: 0 } });
    expect(String(mock.mock.calls[0]?.[0])).toMatch(/\/destinations\?month=7$/);
  });

  it.each([
    [404, { detail: "destination_not_found" }, "not_found"],
    [422, { detail: "unknown_region" }, "invalid_filter"],
    [503, { detail: "database_unavailable" }, "unavailable"],
  ])("maps status %i to a reason", async (status, body, reason) => {
    respond(body, status);
    expect(await getRegions()).toEqual({
      ok: false,
      reason,
      code: body.detail,
    });
  });

  it("copes with error bodies that aren't a simple message", async () => {
    respond({ detail: [{ msg: "bad month" }] }, 422);
    expect(await getRegions()).toMatchObject({ code: "http_422" });
    respond("<html>Bad gateway</html>", 502);
    expect(await getRegions()).toMatchObject({
      reason: "unavailable",
      code: "http_502",
    });
  });

  it("reports an unreachable API without leaking its address", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED 127.0.0.1")),
    );
    expect(await getRegions()).toEqual({
      ok: false,
      reason: "unavailable",
      code: "api_unreachable",
    });
  });

  it.each(["..", "a/b", "%2e%2e", "Upper", ""])(
    "never sends the malformed slug %j",
    async (slug) => {
      const mock = respond({});
      expect(await getDestination(slug)).toMatchObject({ reason: "not_found" });
      expect(mock).not.toHaveBeenCalled();
    },
  );
});
