import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { roleLabel, StopStone } from "@/components/journey/markers";
import { ExampleMap } from "@/components/landing/example-map";
import { HeroRoad, StartForm } from "@/components/landing/start-form";
import { Message } from "@/components/notice";
import { PlacePicture } from "@/components/place-picture";
import { Horizon } from "@/components/terrain";
import {
  type JourneyView,
  kmLabel,
  nightsLabel,
  timeLabel,
  toView,
} from "@/lib/journey-view";
import { getExample, getFeatured } from "@/lib/landing";
import { EXAMPLE_JOURNEY, journeyHref } from "@/lib/journey";
import { getAccount } from "@/lib/review-server";

const BAND = "mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6 sm:pt-24";
const REST = { selected: false, hovered: false, seen: false };

function ExampleStops({ view }: { view: JourneyView }) {
  return (
    <ol
      aria-label={view.title}
      className="mt-6 lg:flex lg:items-center lg:gap-3"
    >
      {view.stops.map((stop, i) => {
        const leg = view.legs[i];
        return (
          <Fragment key={stop.id}>
            <li className="border-line flex items-center gap-3 border-b py-2.5 lg:border-0 lg:py-0">
              <StopStone stop={stop} {...REST} />
              <span className="flex flex-1 items-baseline justify-between lg:block">
                <span className="font-heading block font-bold">
                  {stop.name}
                </span>
                <span className="text-muted text-sm">{roleLabel(stop)}</span>
              </span>
            </li>
            {leg && leg.km !== null && leg.minutes !== null && (
              <li className="text-muted hidden flex-1 text-center text-sm tabular-nums lg:block">
                <span className="sr-only">Drive: </span>
                {kmLabel(leg.km)}
                <span
                  aria-hidden="true"
                  className="bg-pine my-1.5 block h-1 rounded-full"
                />
                {timeLabel(leg.minutes, leg.confirmed)}
              </li>
            )}
          </Fragment>
        );
      })}
    </ol>
  );
}

async function Example({ signedIn }: { signedIn: boolean }) {
  const journey = await getExample();
  if (!journey) return null;
  const view = toView(journey);
  return (
    <section aria-labelledby="example" className={BAND}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="example" className="text-title">
            {view.title}
          </h2>
          <p className="mt-1 tabular-nums">
            {[
              view.km !== null && kmLabel(view.km),
              view.minutes !== null &&
                `${timeLabel(view.minutes, view.confirmed)} driving`,
              nightsLabel(view.nights),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <Link
          // Without an account it opens for reading, like any shared journey.
          href={
            signedIn ? "/journey" : `${journeyHref(EXAMPLE_JOURNEY)}&shared=1`
          }
          className={`btn w-full sm:w-auto ${signedIn ? "btn-main" : "btn-second"}`}
        >
          Open this journey
          <ArrowRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
      <ExampleMap view={view} />
      <ExampleStops view={view} />
      {view.alerts.length > 0 && (
        <div className="mt-6 space-y-2">
          {view.alerts.map((alert) => (
            <Message key={alert.legId + alert.text} tone="alert">
              {alert.text}
            </Message>
          ))}
        </div>
      )}
    </section>
  );
}

const HOW = [
  {
    title: "Answer a few questions",
    text: "Where from, where to, how you travel and how much you want to see on the way.",
  },
  {
    title: "See your route",
    text: "The whole road on one map, with drive times, overnight stops and places to take a break.",
  },
  {
    title: "Shape it with stops",
    text: "Add a lake, stay another night or drop a detour. The route and the totals follow.",
  },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how" className={BAND}>
      <h2 id="how" className="text-title">
        How it works
      </h2>
      <svg
        viewBox="0 0 1100 50"
        aria-hidden="true"
        className="mt-6 hidden w-full md:block"
      >
        <path
          d="M3 42C120 42 150 8 265 8S430 40 540 40 700 8 830 8 1010 36 1097 16"
          fill="none"
          strokeWidth={6}
          strokeLinecap="round"
          className="stroke-pine"
        />
      </svg>
      <ol className="border-pine mt-6 ml-2 space-y-8 border-l-4 md:mt-4 md:ml-0 md:grid md:grid-cols-3 md:gap-10 md:space-y-0 md:border-0">
        {HOW.map(({ title, text }) => (
          <li key={title} className="relative pl-6 md:pl-0">
            <span
              aria-hidden="true"
              className="border-pine bg-page absolute top-1.5 -left-[11px] size-[18px] rounded-full border-4 md:hidden"
            />
            <h3 className="text-subheading">{title}</h3>
            <p className="text-muted mt-1.5">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

async function PlacesNorth() {
  const regions = await getFeatured();
  if (!regions) return null;
  return (
    <section aria-labelledby="places" className={BAND}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="places" className="text-title">
          Places up north
        </h2>
        <Link href="/explore" className="link shrink-0">
          See all places
        </Link>
      </div>
      <div className="mt-6 grid gap-10 md:grid-cols-3">
        {regions.map(({ name, places: [first, ...rest] }) => (
          <div key={name}>
            <h3 className="text-subheading">{name}</h3>
            {first && (
              <Link href={first.href} className="group mt-3 block">
                <PlacePicture
                  picture={first.picture}
                  category={first.category}
                  seed={first.slug}
                  className="aspect-[8/5] w-full rounded-2xl"
                />
                <span className="mt-3 block font-bold underline-offset-4 group-hover:underline">
                  {first.name}
                </span>
                <span className="text-muted inline-block text-sm first-letter:uppercase">
                  {first.category}
                </span>
              </Link>
            )}
            <ul className="border-line mt-3 border-b">
              {rest.map((place) => (
                <li key={place.slug}>
                  <Link
                    href={place.href}
                    className="border-line group flex min-h-12 items-center justify-between gap-3 border-t"
                  >
                    <span className="font-semibold underline-offset-4 group-hover:underline">
                      {place.name}
                    </span>
                    <span className="text-muted text-sm first-letter:uppercase">
                      {place.category}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** For people with an account: straight to planning. */
function StartHero() {
  return (
    <>
      <h1 className="text-display max-w-[7em] md:max-w-none">
        Where are you going?
      </h1>
      <StartForm />
      <p className="bg-page mt-5 w-fit rounded-lg py-1 pr-2">
        Not sure yet?{" "}
        <Link href="/explore" className="link">
          Explore places
        </Link>
      </p>
    </>
  );
}

/** For everyone else: what Safarnama does, and how to get in. */
function WelcomeHero() {
  return (
    <>
      <h1 className="text-display max-w-[11em]">
        Plan your road trip across Pakistan
      </h1>
      <p className="bg-page mt-5 max-w-xl rounded-lg text-lg">
        Tell us where you start and where you want to go. See the whole road on
        a map, with drive times, overnight stops and places worth a break.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <div className="relative">
          <Link
            href="/create-account"
            className="btn btn-main min-h-12 w-full px-6"
          >
            Create an account
          </Link>
          <HeroRoad />
        </div>
        <Link
          href="/sign-in"
          className="btn btn-second bg-page min-h-12 w-full px-6 sm:w-auto"
        >
          Sign in
        </Link>
      </div>
    </>
  );
}

function JoinUs() {
  return (
    <section aria-labelledby="join" className={BAND}>
      <div className="bg-panel rounded-2xl p-6 sm:p-10">
        <h2 id="join" className="text-title">
          Ready for the road?
        </h2>
        <p className="text-muted mt-2 max-w-xl">
          Ask for an account and choose a password. You can sign in once an
          admin has approved it.
        </p>
        <Link href="/create-account" className="btn btn-main mt-6 min-h-12">
          Create an account
          <ArrowRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
    </section>
  );
}

export default async function HomePage() {
  // When we can't tell, the public page is the one that is always right to show.
  const signedIn = (await getAccount()).ok;
  return (
    <div data-wide className="pb-20">
      <section className="relative isolate overflow-hidden">
        <Horizon />
        <div className="mx-auto min-h-[45rem] max-w-6xl px-4 pt-10 sm:px-6 sm:pt-20">
          {signedIn ? <StartHero /> : <WelcomeHero />}
        </div>
      </section>
      <Suspense>
        <Example signedIn={signedIn} />
      </Suspense>
      <HowItWorks />
      <Suspense>
        <PlacesNorth />
      </Suspense>
      <p className={`${BAND} font-heading text-heading`}>
        We&apos;re starting with the road north:
        <br />
        Lahore, Islamabad, Naran and Hunza.
      </p>
      {!signedIn && <JoinUs />}
    </div>
  );
}
