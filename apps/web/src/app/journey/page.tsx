import type { Metadata } from "next";
import Link from "next/link";
import { JourneyScreen } from "@/components/journey/journey-screen";
import { Notice } from "@/components/notice";
import type { SearchParams } from "@/lib/filters";
import { parseJourney, planJourney } from "@/lib/journey";

export const metadata: Metadata = { title: "Your journey" };

function Problem({ title, text }: { title: string; text: string }) {
  return (
    <div role="alert" className="mx-auto max-w-2xl px-4 py-8">
      <Notice title={title}>
        <p>{text}</p>
        <p>
          <Link href="/journey" className="link">
            See the example journey
          </Link>
        </p>
      </Notice>
    </div>
  );
}

export default async function JourneyPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const request = parseJourney(await searchParams);
  const result = request && (await planJourney(request));
  if (!result || (!result.ok && result.reason === "invalid_filter")) {
    return (
      <Problem
        title="We can't open this journey"
        text="The link may be incomplete, or a place on it is no longer listed."
      />
    );
  }
  if (!result.ok) {
    return (
      <Problem
        title="We can't plan this journey right now"
        text="Please try again in a few minutes."
      />
    );
  }
  return <JourneyScreen journey={result.data} />;
}
