import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ServiceUnavailable } from "@/components/notice";
import { TripList } from "@/components/trips/trip-list";
import { requireAccount } from "@/lib/review-server";
import { dayLabel, MAX_RECENT } from "@/lib/trips";
import { getTrips } from "@/lib/trips-server";

export const metadata: Metadata = {
  title: "My trips",
  robots: { index: false },
};

function NoTrips() {
  return (
    <div className="mt-8">
      <svg
        viewBox="0 0 380 70"
        aria-hidden="true"
        className="w-full max-w-sm overflow-visible"
      >
        <path
          d="M5 60C50 45 60 10 110 12S170 45 215 45 290 5 375 8"
          fill="none"
          strokeWidth={3}
          strokeLinecap="round"
          strokeDasharray="0.1 9"
          className="stroke-muted"
        />
        <circle cx={5} cy={60} r={6} className="fill-pine" />
      </svg>
      <h2 className="text-heading mt-6">No trips yet</h2>
      <p className="text-muted mt-2">
        Plan a journey and it will wait for you here.
      </p>
      <Link href="/plan" className="btn btn-main mt-5">
        Plan a journey
      </Link>
    </div>
  );
}

export default async function TripsPage() {
  const failure = await requireAccount("/trips");
  const result = failure ?? (await getTrips());
  if (!result.ok) {
    return (
      <ServiceUnavailable
        failure={result}
        title="We can't load your trips right now"
      />
    );
  }
  const trips = result.data.map((trip) => ({
    ...trip,
    day: dayLabel(trip.updated_at),
  }));
  const saved = trips.filter((trip) => trip.saved);
  const recent = trips.filter((trip) => !trip.saved);
  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title">My trips</h1>
        {trips.length > 0 && (
          <Link href="/plan" className="btn btn-second">
            <Plus aria-hidden="true" className="size-5" />
            Plan a journey
          </Link>
        )}
      </div>
      {trips.length === 0 ? (
        <NoTrips />
      ) : (
        <>
          {saved.length > 0 ? (
            <TripList label="Saved trips" trips={saved} />
          ) : (
            <p className="text-muted mt-4">
              You haven&apos;t saved a trip yet. Save one below to keep it here.
            </p>
          )}
          {recent.length > 0 && (
            <section className="mt-12">
              <h2 className="text-heading">Recent journeys</h2>
              <p className="text-muted mt-1">
                {`We keep the last ${MAX_RECENT} journeys you planned. Save the ones you don't want to lose.`}
              </p>
              <TripList label="Recent journeys" trips={recent} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
