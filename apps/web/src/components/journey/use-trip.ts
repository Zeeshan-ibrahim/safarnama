import { useEffect, useRef, useState } from "react";
import type { Journey, JourneyRequest } from "@/lib/journey";
import { journeyHref } from "@/lib/journey";
import { rememberJourney } from "@/lib/last-journey";
import { type OpenTrip, previewOf, tripError, tripHref } from "@/lib/trips";

class TripError extends Error {}

async function send(
  method: "POST" | "PUT" | "PATCH",
  path: string,
  body: object,
): Promise<OpenTrip> {
  const response = await fetch(`/api/trips${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const answer = (await response.json()) as OpenTrip & { error?: string };
  if (!response.ok) throw new TripError(answer.error ?? "");
  return answer;
}

/**
 * Keeps the open journey in the account: as a recent journey when it is new, and in its own
 * trip when someone edits it. Opening an old link never overwrites a trip, only editing does.
 */
export function useTrip({
  own,
  initial,
  edited: startsEdited,
  request,
  journey,
  ready,
}: {
  own: boolean;
  initial: OpenTrip | null;
  /** Another page has just changed it. */
  edited: boolean;
  request: JourneyRequest;
  journey: Journey;
  /** The route on screen belongs to the address, and nothing is being worked out. */
  ready: boolean;
}) {
  const [trip, setTrip] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useRef(initial?.id ?? null);
  const edited = useRef(startsEdited);
  // One request after another, so an older edit can't land on top of a newer one.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const stored = useRef<string | null>(null);
  const settled = useRef(ready);
  const address = journeyHref(request);

  useEffect(() => {
    settled.current = ready;
  }, [ready]);

  function take(now: OpenTrip) {
    id.current = now.id;
    setTrip(now);
    setProblem(null);
  }

  async function store() {
    const body = { journey: request, preview: previewOf(journey) };
    let now: OpenTrip;
    // Before sending, because someone may make the next change while this one is on its way.
    edited.current = false;
    try {
      now = id.current
        ? await send("PUT", `/${id.current}`, body)
        : await send("POST", "", body);
    } catch (error) {
      // Deleted in another tab, so it is kept as a new one.
      if (!(error instanceof TripError) || error.message !== "trip_not_found") {
        edited.current = true;
        throw error;
      }
      now = await send("POST", "", body);
    }
    take(now);
    rememberJourney(request, now.id);
    // Refreshing the page then opens this trip. Changing the address during a navigation
    // would cancel it, and the next change adds the id anyway.
    const here = `${window.location.pathname}${window.location.search}&`;
    const wanted = tripHref(request, now.id);
    if (
      settled.current &&
      here.startsWith(`${address}&`) &&
      here !== `${wanted}&`
    ) {
      window.history.replaceState(null, "", wanted);
    }
  }

  const enqueue = (work: () => Promise<void>, asked: boolean) => {
    queue.current = queue.current.then(work).catch((error: unknown) => {
      // Nobody asked to keep a recent journey, so there is nothing to report.
      if (!asked) return;
      setProblem(tripError(error instanceof TripError ? error.message : ""));
    });
    return queue.current;
  };

  useEffect(() => {
    if (!own || !ready || stored.current === address) return;
    if (id.current && !edited.current) return;
    stored.current = address;
    void enqueue(store, trip?.saved ?? false);
    // Only for a new address. The functions always see the journey of this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own, ready, address]);

  return {
    trip,
    busy,
    /** Only for a saved trip, or after pressing Save. */
    problem,
    markEdited: () => {
      edited.current = true;
    },
    hrefFor: (next: JourneyRequest) => tripHref(next, id.current),
    save: async (): Promise<boolean> => {
      setBusy(true);
      let done = false;
      await enqueue(async () => {
        if (!id.current || edited.current) await store();
        take(await send("PATCH", `/${id.current}`, { saved: true }));
        done = true;
      }, true);
      setBusy(false);
      return done;
    },
  };
}
