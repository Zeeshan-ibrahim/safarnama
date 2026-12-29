import type { Metadata } from "next";
import Link from "next/link";
import { cache, type ReactNode } from "react";
import { JourneyScreen } from "@/components/journey/journey-screen";
import { ServiceUnavailable } from "@/components/notice";
import { TryAgain } from "@/components/plan/try-again";
import { Horizon } from "@/components/terrain";
import type { SearchParams } from "@/lib/filters";
import {
  journeyHref,
  type JourneyRequest,
  parseJourney,
  planJourney,
} from "@/lib/journey";
import { summaryOf, toView } from "@/lib/journey-view";
import { getAccount, requireAccount } from "@/lib/review-server";
import { isTripId } from "@/lib/trips";
import { getTrip } from "@/lib/trips-server";

/** The page and its title need the same journey, so it is planned once per visit. */
const plan = cache((key: string) =>
  planJourney(JSON.parse(key) as JourneyRequest),
);

/** A shared link can be read by anyone. Changing it, or having your own, needs an account. */
const isShared = (params: SearchParams) => params.shared === "1";

type Props = { searchParams: Promise<SearchParams> };

export async function generateMetadata({
  searchParams,
}: Props): Promise<Metadata> {
  // A journey is for whoever has its link, not for search engines.
  const robots = { index: false };
  const params = await searchParams;
  if (!isShared(params) && !(await getAccount()).ok) {
    return { title: "Your journey", robots };
  }
  const request = parseJourney(params);
  const result = request && (await plan(JSON.stringify(request)));
  if (!request || !result?.ok) return { title: "Your journey", robots };
  const view = toView(result.data);
  const description = summaryOf(view).join(" · ");
  const image = journeyHref(request).replace("/journey?", "/journey/image?");
  return {
    title: view.title,
    description,
    robots,
    openGraph: {
      title: view.title,
      description,
      images: [
        { url: image, width: 1200, height: 630, alt: `Route: ${view.title}` },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

function Problem({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div data-wide className="relative isolate flex-1 pb-44">
      <div role="alert" className="mx-auto w-full max-w-[720px] px-4 pt-12">
        <h1 className="text-title">{title}</h1>
        <p className="text-muted mt-3">{text}</p>
        {children}
      </div>
      <div className="absolute inset-x-0 bottom-0 -z-10 h-28">
        <Horizon low />
      </div>
    </div>
  );
}

export default async function JourneyPage({ searchParams }: Props) {
  const params = await searchParams;
  if (!isShared(params)) {
    const failure = await requireAccount("/journey", params);
    if (failure) {
      return (
        <ServiceUnavailable
          failure={failure}
          title="We can't open your journey right now"
        />
      );
    }
  }
  const request = parseJourney(params);
  const own = !isShared(params) && params.stop !== undefined;
  const [result, trip] = await Promise.all([
    request && plan(JSON.stringify(request)),
    own && isTripId(params.trip) ? getTrip(params.trip) : null,
  ]);
  if (
    !request ||
    !result ||
    (!result.ok && result.reason === "invalid_filter")
  ) {
    return (
      <Problem
        title="We can't find that journey"
        text="The link may be incomplete, or a place on it is no longer listed. If someone sent it to you, ask them for a new link."
      >
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/plan" className="btn btn-main">
            Plan a journey
          </Link>
          <Link href="/explore" className="btn btn-second">
            Explore places
          </Link>
        </div>
      </Problem>
    );
  }
  return (
    <JourneyScreen
      request={request}
      journey={result.ok ? result.data : null}
      shared={isShared(params)}
      own={own}
      // Without an answer the journey still opens. It is then kept as a recent one.
      trip={trip?.ok ? trip.data : null}
      changed={params.changed === "1"}
      show={/^\d$/.test(String(params.show)) ? Number(params.show) : null}
      problem={
        <Problem
          title="We can't plan this journey right now"
          text="Your stops are kept in the link. Try again in a few minutes."
        >
          <TryAgain />
        </Problem>
      }
    />
  );
}
