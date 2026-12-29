import { CircleDot, type LucideIcon, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { AnswerLinks, type Places } from "@/components/plan/answers";
import { Finding } from "@/components/plan/finding";
import { ProgressRoad } from "@/components/plan/progress-road";
import { Question } from "@/components/plan/question";
import { TryAgain } from "@/components/plan/try-again";
import { ServiceUnavailable } from "@/components/notice";
import { Horizon } from "@/components/terrain";
import type { SearchParams } from "@/lib/filters";
import { journeyHref, suggestStops } from "@/lib/journey";
import { lookUpPlaces } from "@/lib/places";
import { requireAccount } from "@/lib/review-server";
import {
  type Answers,
  nextStep,
  parseAnswers,
  parseStep,
  planHref,
  STEPS,
} from "@/lib/trip";

export const metadata: Metadata = { title: "Plan a journey" };

function Frame({ at, children }: { at: number; children: ReactNode }) {
  return (
    <div data-wide className="relative isolate flex-1 pb-44">
      <div className="mx-auto w-full max-w-[720px] px-4 pt-8 sm:pt-14">
        <ProgressRoad step={at} />
        {children}
      </div>
      <div className="absolute inset-x-0 bottom-0 -z-10 h-28">
        <Horizon low />
      </div>
    </div>
  );
}

function Change({
  href,
  title,
  text,
  Icon,
}: {
  href: string;
  title: string;
  text: string;
  Icon: LucideIcon;
}) {
  return (
    <Link
      href={href}
      className="border-field hover:bg-panel flex items-center gap-4 rounded-lg border p-4"
    >
      <Icon aria-hidden="true" className="text-pine size-6 shrink-0" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="text-muted block text-sm">{text}</span>
      </span>
    </Link>
  );
}

/** Works out the overnight stops, then opens the journey. */
async function FindRoad({
  answers,
  places,
}: {
  answers: Required<Answers>;
  places: Required<Places>;
}) {
  const result = await suggestStops({
    start: answers.from,
    destination: answers.to,
    style: answers.style,
  });
  if (result.ok && result.data.stops.length > 0) {
    redirect(journeyHref({ stops: result.data.stops, style: answers.style }));
  }
  const noRoad = result.ok && result.data.reason !== "routing_unavailable";
  return (
    <Frame at={STEPS.length}>
      <AnswerLinks answers={answers} places={places} except={null} />
      <div role="alert" className="mt-6">
        <h1 className="text-title">
          {noRoad
            ? "We couldn't find a road"
            : "We can't work out routes right now"}
        </h1>
        <p className="text-muted mt-3">
          {noRoad
            ? `We don't know a road from ${places.from.name} to ${places.to.name}. Your other answers are kept.`
            : "Your answers are kept. Try again in a few minutes."}
        </p>
      </div>
      {noRoad ? (
        <div className="mt-6 space-y-3">
          <Change
            href={planHref(answers, "to")}
            title="Change where you go"
            text="Try a town close to it"
            Icon={MapPin}
          />
          <Change
            href={planHref(answers, "from")}
            title="Change where you start"
            text={`You chose ${places.from.name}`}
            Icon={CircleDot}
          />
        </div>
      ) : (
        <TryAgain />
      )}
    </Frame>
  );
}

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const failure = await requireAccount("/plan", params);
  if (failure) {
    return (
      <ServiceUnavailable
        failure={failure}
        title="We can't plan journeys right now"
      />
    );
  }
  const answers = parseAnswers(params);
  const refs = [answers.from, answers.to].filter((ref) => ref !== undefined);
  const found = refs.length > 0 ? await lookUpPlaces(refs) : null;
  if (found && !found.ok) {
    return (
      <Frame at={0}>
        <div role="alert" className="mt-6">
          <h1 className="text-title">We can&apos;t plan journeys right now</h1>
          <p className="text-muted mt-3">
            Your answers are kept. Try again in a few minutes.
          </p>
        </div>
        <TryAgain />
      </Frame>
    );
  }

  const place = (ref: string | undefined) =>
    found?.data.find((option) => option.ref === ref);
  const places = { from: place(answers.from), to: place(answers.to) };
  // A place that is no longer listed is asked again.
  answers.from = places.from?.ref;
  answers.to = places.to?.ref;

  const step = nextStep(answers, parseStep(params));
  if (step === null) {
    return (
      <Suspense key={planHref(answers)} fallback={<Finding at={0} />}>
        <FindRoad
          answers={answers as Required<Answers>}
          places={places as Required<Places>}
        />
      </Suspense>
    );
  }
  return (
    <Frame at={STEPS.indexOf(step)}>
      <AnswerLinks answers={answers} places={places} except={step} />
      <Question key={step} step={step} answers={answers} places={places} />
    </Frame>
  );
}
