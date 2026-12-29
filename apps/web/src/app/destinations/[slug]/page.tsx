import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { DestinationView } from "@/components/destination-view";
import { ServiceUnavailable } from "@/components/notice";
import { getDestination } from "@/lib/api";
import { requireAccount } from "@/lib/review-server";

type Props = { params: Promise<{ slug: string }> };

// Shared by the metadata and the page, so each request calls the API once.
const load = cache(getDestination);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await load((await params).slug);
  return { title: result.ok ? result.data.name : "Destination" };
}

export default async function DestinationPage({ params }: Props) {
  const { slug } = await params;
  const failure = await requireAccount(`/destinations/${slug}`);
  if (failure) return <ServiceUnavailable failure={failure} />;
  const result = await load(slug);
  if (result.ok) return <DestinationView destination={result.data} />;
  if (result.reason === "not_found") notFound();
  return <ServiceUnavailable failure={result} />;
}
